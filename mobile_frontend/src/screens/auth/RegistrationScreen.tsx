import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ImageBackground,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  validateEmail,
  validatePassword,
  validatePhone,
  formatPhone,
  validateAadhaar,
  formatAadhaar,
  validateName,
  validateTeamName,
  validateExperience,
  validateAddress,
  normalizeAddress,
  sanitizeAddressInput,
  preventSpaceKey,
  preventLeadingSpaceKey,
  preventNonDigitKey,
  preventInvalidNameKey,
  processNameInput,
  preventInvalidTeamNameKey,
  processTeamNameInput,
  preventInvalidTalukKey,
  processTalukInput,
  normalizeSpaces,
  sanitizeSpaceCollapsedInput,
  validateClubOrAcademyName,
  validateStudyingInstitution,
  validateStudyLevel,
  validateStudyBranchOrClass,
  validateWorkingInstitution,
  validateDeclarationDate,
  validateDeclarationPlace,
  ddmmyyyyToYyyyMmDd,
  yyyyMmDdToDdMmYyyy,
  getTodayYyyyMmDd,
} from '../../utils/validation';
import { FontAwesome } from '@expo/vector-icons';
import { useAppNavigation } from '../../navigation/AppNavigator';
import { ScorerApi, PlayerApi, getAuthToken, fetchMasterSettings, resolveImageUrl } from '../../services/api';
import { TurnstileWidget } from '../../components/common/TurnstileWidget';
import { CalendarPickerModal } from '../../components/common/CFVDDatePickerModal';
import { validatePassportPhotoFile, ClientFaceAnalysis } from '../../utils/passportPhotoValidator';
import { PassportPhotoCropperModal } from '../../components/common/PassportPhotoCropperModal';
import { adminApi } from '../../admin/services/adminApi';
import { showSuccess, showError, showWarning, showInfo } from '../../utils/sweetalert';
import EmailDomainSuggestions from '../../components/common/EmailDomainSuggestions';
import {
  detectInAppBrowser,
  generateGoogleNonce,
  getGoogleWebClientId,
  isGoogleAuthAvailableOnPlatform,
  renderGoogleSignInButton,
} from '../../utils/googleAuth';

export type RegistrationRole = 'PLAYER' | 'TEAM' | 'SCORER' | 'UMPIRE';

export interface SquadPlayer {
  id: string;
  player_id?: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  mobile?: string;
  aadhaar?: string;
}

const COMMON_ROLES = [
  'Captain',
  'Vice Captain',
  'Wicket Keeper',
  'Batsman',
  'Batter',
  'Bowler',
  'All-Rounder'
];

const PLAYER_ROLES = ['Batsman', 'Bowler', 'All-Rounder', 'Wicket Keeper', 'Captain', 'Vice Captain'];
const AGE_CATEGORIES = ['Senior Men', "Women's Senior", 'Under-23', 'Under-19', 'Under-16', 'Under-14', 'Under-12'];
const BATTING_STYLES = ['Right-Handed Batsman', 'Left-Handed Batsman'];
const BOWLING_ARMS = ['Right-arm', 'Left-arm'];
const BOWLING_CATEGORIES = ['Fast Bowler', 'Medium Pacer', 'Spin Bowler'];

const BOWLING_ACTIONS_MAP: Record<string, Record<string, string[]>> = {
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

const WICKET_KEEPER_SPECIALIZATIONS = [
  'Wicket Keeper Batsman',
  'Specialist Wicket Keeper'
];

const BOWLING_STYLES = ['Right-Arm Fast', 'Right-Arm Fast-Medium', 'Right-Arm Medium Pace', 'Right-Arm Medium-Fast', 'Off Spinner (Off Break)', 'Leg Spinner (Leg Break)', 'Left-Arm Fast', 'Left-Arm Orthodox (Finger Spin)', 'Left-Arm Chinaman (Wrist Spin)'];
const TALUKS = [
  'Virudhunagar',
  'Sivakasi',
  'Rajapalayam',
  'Srivilliputhur',
  'Aruppukottai',
  'Sattur',
  'Kariapatti',
  'Tiruchuli',
  'Vembakottai'
];
const TALUK_OPTIONS = [...TALUKS, 'Other'];
const SCORER_LEVELS = ['District Certified', 'State Panel', 'Club Scorer', 'Trainee Scorer'];

const UMPIRE_QUALIFICATIONS = [
  'State Panel A (Senior)',
  'State Panel B',
  'BCCI Level 1 Certified',
  'District Senior Panel',
  'District Certified Umpire',
  'Trainee Umpire'
];
const GENDERS = ['Male', 'Female', 'Other'];
const UMPIRE_SPECIALIZATIONS = [
  'On-field Umpire',
  'Third / TV Umpire',
  'Reserve Umpire',
  'Match Referee & Official'
];
const DISTRICT_OPTIONS = [
  'Virudhunagar',
  'Madurai',
  'Sivakasi',
  'Rajapalayam',
  'Srivilliputhur',
  'Aruppukottai',
  'Sattur',
  'Chennai',
  'Coimbatore',
  'Tirunelveli',
  'Other'
];
const STATE_OPTIONS = [
  'Tamil Nadu',
  'Kerala',
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Pondicherry',
  'Other'
];

const getInitialCategoryOptions = (categoryKey: string, defaultList: string[], ensureOther = false): string[] => {
  let list = [...defaultList];
  if (ensureOther && !list.includes('Other')) {
    list.push('Other');
  }
  return Array.from(new Set(list));
};

const SAMPLE_15_SQUAD: Array<{ name: string; email: string; role: string }> = [
  { name: 'R Saravanan', email: 'saravanan.r@strikerscc.org', role: 'Captain' },
  { name: 'S Karthik', email: 'karthik.s@strikerscc.org', role: 'Vice Captain' },
  { name: 'K Murugan', email: 'murugan.k@strikerscc.org', role: 'Wicket Keeper' },
  { name: 'V Vignesh', email: 'vignesh.v@strikerscc.org', role: 'Bowler' },
  { name: 'M Ashwin Kumar', email: 'ashwin.k@strikerscc.org', role: 'All-Rounder' },
  { name: 'P Vijay Anand', email: 'vijay.a@strikerscc.org', role: 'Batter' },
  { name: 'B Dinesh Babu', email: 'dinesh.b@strikerscc.org', role: 'Batter' },
  { name: 'T Praveen Raj', email: 'praveen.r@strikerscc.org', role: 'Bowler' },
  { name: 'A Suresh Kumar', email: 'suresh.k@strikerscc.org', role: 'Bowler' },
  { name: 'N Bala Murugan', email: 'bala.m@strikerscc.org', role: 'Bowler' },
  { name: 'G Arun Pandian', email: 'arun.p@strikerscc.org', role: 'Batter' },
  { name: 'C Manikandan', email: 'manikandan.c@strikerscc.org', role: 'All-Rounder' },
  { name: 'E Gokul Nath', email: 'gokul.n@strikerscc.org', role: 'Bowler' },
  { name: 'L Selva Ganesh', email: 'selva.g@strikerscc.org', role: 'Batter' },
  { name: 'D Rajesh', email: 'rajesh.d@strikerscc.org', role: 'Wicket Keeper' }
];

export const REGISTRATION_ROLES: { key: RegistrationRole; label: string; icon: string; desc: string }[] = [
  { key: 'PLAYER', label: 'Player', icon: '🏏', desc: 'Individual player enrollment & district ID' },
  { key: 'TEAM', label: 'Team', icon: '🛡️', desc: 'Club & institution team squad registration' },
  { key: 'SCORER', label: 'Scorer', icon: '📋', desc: 'Certified match scorer accreditation' },
  { key: 'UMPIRE', label: 'Umpire', icon: '⚖️', desc: 'Official umpire panel accreditation' }
];

const PickerContext = React.createContext<((title: string, options: string[], selectedValue: string, onSelect: (val: string) => void) => void) | null>(null);

const DropdownField = React.memo(({
  label,
  value,
  options,
  onSelect,
  style
}: {
  label: string;
  value: string;
  options: string[];
  onSelect: (val: string) => void;
  style?: any;
}) => {
  const openPicker = React.useContext(PickerContext);
  return (
    <View style={[{ flex: 1 }, style]}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={styles.dropdownBox}
        activeOpacity={0.7}
        onPress={() => {
          if (openPicker) {
            openPicker(`Select ${label.replace(' *', '')}`, options, value, onSelect);
          }
        }}
      >
        <Text style={styles.dropdownText} numberOfLines={1}>
          {value || 'Select...'}
        </Text>
        <Text style={styles.dropdownChevron}>▾</Text>
      </TouchableOpacity>
    </View>
  );
});
DropdownField.displayName = 'DropdownField';

const FormRow = ({ isMobile, style, children }: { isMobile: boolean; style?: any; children: React.ReactNode }) => {
  if (!isMobile) {
    return (
      <FormRow isMobile={isMobile}>
        {children}
      </FormRow>
    );
  }
  return (
    <FormRow isMobile={isMobile}>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        const prevStyle = (child.props as any)?.style;
        return React.cloneElement(child as React.ReactElement<any>, {
          style: [prevStyle, { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' }]
        });
      })}
    </FormRow>
  );
};

interface RegistrationScreenProps {
  onExit?: () => void;
  adminMode?: boolean;
  initialRole?: RegistrationRole;
  onAdminSuccess?: () => void;
}

export default function RegistrationScreen({ onExit, adminMode = false, initialRole, onAdminSuccess }: RegistrationScreenProps = {}) {
  const { navigate, goBack, params } = useAppNavigation();

  const getInitialRole = (): RegistrationRole => {
    const r = ((initialRole || params?.initialRole) as string)?.toUpperCase();
    if (r === 'PLAYER') return 'PLAYER';
    if (r === 'TEAM' || r === 'COACH') return 'TEAM';
    if (r === 'SCORER') return 'SCORER';
    if (r === 'UMPIRE') return 'UMPIRE';
    return adminMode ? 'PLAYER' : 'TEAM';
  };

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktop = windowWidth >= 768;
  const isMobile = windowWidth < 640;

  const [activeRole, setActiveRole] = useState<RegistrationRole>(getInitialRole());
  const [isDemoFilled, setIsDemoFilled] = useState<boolean>(false);
  const [isSampleSquadFilled, setIsSampleSquadFilled] = useState<boolean>(false);
  const activeRoleObj = REGISTRATION_ROLES.find((r) => r.key === activeRole) || REGISTRATION_ROLES[0];

  const openPicker = (title: string, options: string[], selectedValue: string, onSelect: (val: string) => void) => {
    setPickerState({
      visible: true,
      title,
      options,
      selectedValue,
      onSelect
    });
  };

  // Global loading and status
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSendingOtp, setIsSendingOtp] = useState<boolean>(false);
  const [turnstileToken, setTurnstileTokenState] = useState<string | null>(null);
  const turnstileTokenRef = useRef<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState<number>(0);
  const setTurnstileToken = React.useCallback((tok: string | null) => {
    turnstileTokenRef.current = tok;
    setTurnstileTokenState(tok);
  }, []);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<'info' | 'success' | 'error' | null>(null);

  // OTP & Password State
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpCode, setOtpCode] = useState<string>('');
  const [isEmailVerifiedState, setIsEmailVerified] = useState<boolean>(true);
  const isEmailVerified = true;
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Google Sign-In & Mailbox Prompt State (Player Registration Primary Flow)
  const [googleVerificationToken, setGoogleVerificationToken] = useState<string | null>(null);
  const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState<string | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [isVerifyingGoogle, setIsVerifyingGoogle] = useState<boolean>(false);
  const [showMailboxChoice, setShowMailboxChoice] = useState<boolean>(false);
  const [mailboxChoiceDismissed, setMailboxChoiceDismissed] = useState<boolean>(false);
  const [playerVerificationMethod, setPlayerVerificationMethod] = useState<'NONE' | 'GOOGLE' | 'OTP'>('NONE');
  const [guardianConsent, setGuardianConsent] = useState<boolean>(false);
  const googleButtonContainerRef = useRef<any>(null);
  const mailboxGoogleBtnRef = useRef<any>(null);
  const googleNonceRef = useRef<string>(generateGoogleNonce());
  const inAppBrowser = Platform.OS === 'web' ? detectInAppBrowser() : { isInApp: false, appName: null };

  const handleGoogleCredential = async (credential: string) => {
    setIsVerifyingGoogle(true);
    setGoogleAuthError(null);
    const activeTurnstile = turnstileTokenRef.current || undefined;
    try {
      const res = await ScorerApi.verifyGoogleAuth({
        credential,
        purpose: 'register',
        nonce: googleNonceRef.current,
        turnstileToken: activeTurnstile,
      });
      // Reset single-use Turnstile token for any subsequent verification attempt
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      if (res && res.success && res.googleVerificationToken) {
        const verifiedMail = String(res.email || '').trim().toLowerCase();
        setGoogleVerificationToken(res.googleVerificationToken);
        setGoogleVerifiedEmail(verifiedMail);
        setPEmail(verifiedMail);
        if (!pName.trim() && res.name) {
          setPName(String(res.name).trim().toUpperCase());
        }
        setIsEmailVerified(true);
        setOtpSent(false);
        setShowMailboxChoice(false);
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.email;
          return next;
        });
        await showSuccess(
          'Google Email Verified',
          `✓ ${verifiedMail} verified via Google. Please create your password below to submit registration.`,
          2200
        );
      } else {
        setGoogleAuthError(res?.message || 'Google verification failed. Please use Email OTP below.');
      }
    } catch (err: any) {
      // Reset single-use Turnstile token so retry works cleanly
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      const isAlreadyRegistered =
        err?.status === 409 ||
        err?.data?.status === 409 ||
        /already|complete registration with this email|sign in/i.test(String(err?.message || ''));
      if (isAlreadyRegistered) {
        const alreadyMsg = 'This email is already registered! Please go to Login and sign in with your account.';
        setGoogleAuthError(alreadyMsg);
        setFieldErrors((prev) => ({ ...prev, email: alreadyMsg }));
        showWarning('Already Registered', alreadyMsg);
      } else {
        const msg = err?.message || 'Google verification failed. You can verify using Email OTP below.';
        setGoogleAuthError(msg);
        showError('Google Verification', msg);
      }
    } finally {
      setIsVerifyingGoogle(false);
    }
  };

  // Cricket OTP Popup Modal State
  const [isOtpModalVisible, setIsOtpModalVisible] = useState<boolean>(false);
  const [popupEmail, setPopupEmail] = useState<string>('');
  const [otpModalError, setOtpModalError] = useState<string | null>(null);
  const [otpModalSuccess, setOtpModalSuccess] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  // Pending Admin Approval Popup Modal State
  const [showApprovalPendingModal, setShowApprovalPendingModal] = useState<boolean>(false);
  const [pendingApprovalData, setPendingApprovalData] = useState<{
    name: string;
    email: string;
    role: string;
    certificationLevel?: string;
    taluk?: string;
  } | null>(null);

  // Cooldown countdown effect for Resend OTP
  useEffect(() => {
    let timer: any;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [resendCooldown]);

  // Dynamic Master Settings Options (Taluk, Roles, Batting, Age, Certs, State)
  const [dynamicTaluks, setDynamicTaluks] = useState<string[]>(() =>
    getInitialCategoryOptions('taluk_jurisdiction', TALUK_OPTIONS, true)
  );
  const [dynamicPlayerRoles, setDynamicPlayerRoles] = useState<string[]>(() =>
    getInitialCategoryOptions('playing_role', PLAYER_ROLES)
  );
  const [dynamicBattingStyles, setDynamicBattingStyles] = useState<string[]>(() =>
    getInitialCategoryOptions('batting_style', BATTING_STYLES)
  );
  const [dynamicAgeCategories, setDynamicAgeCategories] = useState<string[]>(() =>
    getInitialCategoryOptions('age_category', AGE_CATEGORIES)
  );
  const [dynamicScorerLevels, setDynamicScorerLevels] = useState<string[]>(() =>
    getInitialCategoryOptions('certification_level', SCORER_LEVELS)
  );
  const [dynamicUmpireQualifications, setDynamicUmpireQualifications] = useState<string[]>(() =>
    getInitialCategoryOptions('umpire_certification', UMPIRE_QUALIFICATIONS)
  );
  const [dynamicStates, setDynamicStates] = useState<string[]>(() =>
    getInitialCategoryOptions('state', STATE_OPTIONS, true)
  );

  useEffect(() => {
    let isMounted = true;

    const resolveCategory = (key: string, backendItems: any[] | undefined, defaultList: string[], ensureOther = false) => {
      // Clean up legacy localStorage if any
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem(`mset_added_${key}`);
          localStorage.removeItem(`mset_del_${key}`);
        } catch (e) {}
      }

      let dbNames: string[] = [];
      if (backendItems && Array.isArray(backendItems) && backendItems.length > 0) {
        dbNames = backendItems
          .filter((i: any) => i && i.is_active !== false)
          .map((i: any) => (typeof i === 'string' ? i : i.name))
          .map((s: string) => String(s || '').trim())
          .filter(Boolean);
      }

      // If database returned items, use database list directly (truly dynamic from MongoDB)
      let list = dbNames.length > 0 ? dbNames : [...defaultList];
      if (ensureOther && !list.includes('Other')) {
        list.push('Other');
      }
      return Array.from(new Set(list));
    };

    const loadDynamicMasterOptions = async () => {
      try {
        const res = await fetchMasterSettings();
        if (isMounted) {
          const flatList: any[] = Array.isArray(res)
            ? res
            : Array.isArray(res?.data)
            ? res.data
            : [];
          const g = res && res.grouped ? res.grouped : {};

          const extractItemsForCategory = (catKey: string): any[] => {
            if (g[catKey]?.items?.length) return g[catKey].items;
            const clean = catKey.toLowerCase().replace(/[-\s]/g, '_');
            const fromFlat = flatList.filter(
              (i: any) => (i.category || '').toLowerCase().replace(/[-\s]/g, '_') === clean
            );
            return fromFlat;
          };

          const taluks = resolveCategory('taluk_jurisdiction', extractItemsForCategory('taluk_jurisdiction'), TALUK_OPTIONS, true).filter((t: string) => t.toLowerCase() !== 'watrap');
          const roles = resolveCategory('playing_role', extractItemsForCategory('playing_role'), PLAYER_ROLES);
          const batting = resolveCategory('batting_style', extractItemsForCategory('batting_style'), BATTING_STYLES);
          const ages = resolveCategory('age_category', extractItemsForCategory('age_category'), AGE_CATEGORIES);
          const scorerLevels = resolveCategory('certification_level', extractItemsForCategory('certification_level'), SCORER_LEVELS);
          const umpireQuals = resolveCategory('umpire_certification', extractItemsForCategory('umpire_certification'), UMPIRE_QUALIFICATIONS);
          const states = resolveCategory('state', extractItemsForCategory('state'), STATE_OPTIONS, true);

          setDynamicTaluks(taluks);
          setDynamicPlayerRoles(roles);
          setDynamicBattingStyles(batting);
          setDynamicAgeCategories(ages);
          setDynamicScorerLevels(scorerLevels);
          setDynamicUmpireQualifications(umpireQuals);
          setDynamicStates(states);

          // Auto-align selections with live database options
          setPRole(c => (roles.includes(c) ? c : roles[0] || c));
          setPTaluk(c => (taluks.includes(c) ? c : taluks[0] || c));
          setPBattingStyle(c => (batting.includes(c) ? c : batting[0] || c));
          setPCategory(c => (ages.includes(c) ? c : ages[0] || c));
          setTeamTaluk(c => (taluks.includes(c) ? c : taluks[0] || c));
          setSquadPlayerRole(c => (roles.includes(c) ? c : roles[0] || c));
          setSLevel(c => (scorerLevels.includes(c) ? c : scorerLevels[0] || c));
          setSTaluk(c => (taluks.includes(c) ? c : taluks[0] || c));
          setUQualification(c => (umpireQuals.includes(c) ? c : umpireQuals[0] || c));
          setUDistrict(c => (taluks.includes(c) ? c : taluks[0] || c));
          setUState(c => (states.includes(c) ? c : states[0] || c));
        }
      } catch (err) {
        if (isMounted) {
          setDynamicTaluks(getInitialCategoryOptions('taluk_jurisdiction', TALUK_OPTIONS, true));
          setDynamicPlayerRoles(getInitialCategoryOptions('playing_role', PLAYER_ROLES));
          setDynamicBattingStyles(getInitialCategoryOptions('batting_style', BATTING_STYLES));
          setDynamicAgeCategories(getInitialCategoryOptions('age_category', AGE_CATEGORIES));
          setDynamicScorerLevels(getInitialCategoryOptions('certification_level', SCORER_LEVELS));
          setDynamicUmpireQualifications(getInitialCategoryOptions('umpire_certification', UMPIRE_QUALIFICATIONS));
          setDynamicStates(getInitialCategoryOptions('state', STATE_OPTIONS, true));
        }
      }
    };

    loadDynamicMasterOptions();

    // Listen to window focus or storage/custom events to automatically pick up admin updates
    let syncHandler: any = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      syncHandler = () => loadDynamicMasterOptions();
      window.addEventListener('focus', syncHandler);
      window.addEventListener('storage', syncHandler);
      window.addEventListener('master_settings_updated', syncHandler);
    }

    return () => {
      isMounted = false;
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.removeEventListener === 'function' && syncHandler) {
        window.removeEventListener('focus', syncHandler);
        window.removeEventListener('storage', syncHandler);
        window.removeEventListener('master_settings_updated', syncHandler);
      }
    };
  }, []);

  // 1. PLAYER REGISTRATION STATE
  const [pName, setPName] = useState<string>('');
  const [pEmail, setPEmail] = useState<string>('');
  const [pMobile, setPMobile] = useState<string>('');
  const [pAadhaar, setPAadhaar] = useState<string>('');
  const [pRole, setPRole] = useState<string>('Batsman');
  const [pCategory, setPCategory] = useState<string>('Senior Men');
  const [pTaluk, setPTaluk] = useState<string>('Virudhunagar');
  const [pCustomTaluk, setPCustomTaluk] = useState<string>('');
  const [pBattingStyle, setPBattingStyle] = useState<string>('Right-Handed Batsman');
  const [pBowlingArm, setPBowlingArm] = useState<string>('Right-arm');
  const [pBowlingCategory, setPBowlingCategory] = useState<string>('Fast Bowler');
  const [pBowlingAction, setPBowlingAction] = useState<string>('Right-Arm Fast');
  const [pKeeperSpec, setPKeeperSpec] = useState<string>('Wicket Keeper Batsman');
  const [pClub, setPClub] = useState<string>('');
  const [pAgreed, setPAgreed] = useState<boolean>(true);
  const [pFatherName, setPFatherName] = useState<string>('');
  const [pDob, setPDob] = useState<string>('');
  const [pAge, setPAge] = useState<string>('');
  const [pPlaceOfBirth, setPPlaceOfBirth] = useState<string>('');
  const [pAddress, setPAddress] = useState<string>('');
  const [pOccupationType, setPOccupationType] = useState<'STUDYING' | 'WORKING' | 'NONE'>('STUDYING');
  const [pWorkingInstitution, setPWorkingInstitution] = useState<string>('');
  const [pStudyingInstitution, setPStudyingInstitution] = useState<string>('');
  const [pStudyLevel, setPStudyLevel] = useState<'COLLEGE' | 'SCHOOL'>('COLLEGE');
  const [pBranchYearSec, setPBranchYearSec] = useState<string>('');
  const [pClassSection, setPClassSection] = useState<string>('');
  const [pBatterHand, setPBatterHand] = useState<'RH' | 'LH'>('RH');
  const [pBatterPosition, setPBatterPosition] = useState<'OPEN' | 'TOP_ORDER' | 'MIDDLE_ORDER'>('TOP_ORDER');
  const [pBowlerHand, setPBowlerHand] = useState<'RH' | 'LH' | ''>('RH');
  const [pBowlerType, setPBowlerType] = useState<'MEDIUM' | 'OFF_SPIN' | 'LEG_SPINNER' | 'ORTHODOX' | 'CHINAMAN' | ''>('MEDIUM');
  const [pIsWicketKeeper, setPIsWicketKeeper] = useState<boolean>(false);
  const [pIsCaptain, setPIsCaptain] = useState<boolean>(false);
  const [pTeamId, setPTeamId] = useState<string>('');
  const [pAadhaarCardImage, setPAadhaarCardImage] = useState<string>('');
  const [pBonafideImage, setPBonafideImage] = useState<string>('');
  const [pOfferLetterImage, setPOfferLetterImage] = useState<string>('');
  const [approvedTeamsList, setApprovedTeamsList] = useState<Array<{ id: string; name: string; taluk?: string }>>([]);
  const [teamDropdownOpen, setTeamDropdownOpen] = useState<boolean>(false);
  const [pDeclarationPlace, setPDeclarationPlace] = useState<string>('Virudhunagar');
  const [pDeclarationDate, setPDeclarationDate] = useState<string>(() => getTodayYyyyMmDd());
  const [pPhoto, setPPhoto] = useState<string>('');
  const [pPhotoClientAnalysis, setPPhotoClientAnalysis] = useState<ClientFaceAnalysis | null>(null);
  const [pPhotoCheckMsg, setPPhotoCheckMsg] = useState<string>('');
  const [showPhotoCropper, setShowPhotoCropper] = useState<boolean>(false);
  const [pPhotoConsent, setPPhotoConsent] = useState<boolean>(true);
  const [pGuardianConsent, setPGuardianConsent] = useState<boolean>(true);
  const [calendarTarget, setCalendarTarget] = useState<'DOB' | 'DECLARATION' | null>(null);

  useEffect(() => {
    ScorerApi.getTeams()
      .then((res: any) => {
        const raw = Array.isArray(res?.teams) ? res.teams : (Array.isArray(res?.data) ? res.data : []);
        const approved = raw
          .filter((t: any) => {
            const st = String(t.status || '').toUpperCase();
            return st === 'APPROVED' || st === 'ACTIVE';
          })
          .map((t: any) => ({
            id: String(t.id || t.team_id || t._id || ''),
            name: String(t.name || t.team_name || '').trim(),
            taluk: t.taluk || t.city || 'Virudhunagar'
          }))
          .filter((t: any) => t.id && t.name);
        setApprovedTeamsList(approved);
      })
      .catch(() => {});
  }, []);

  // Helper to retrieve valid bowling action options for given arm & category
  const getBowlingActionOptions = (arm: string, category: string): string[] => {
    const validArm = arm === 'Left-arm' ? 'Left-arm' : 'Right-arm';
    const catMap = BOWLING_ACTIONS_MAP[validArm] || BOWLING_ACTIONS_MAP['Right-arm'];
    return catMap[category] || catMap['Fast Bowler'] || ['Fast Bowler'];
  };

  const handleRoleChange = (newRole: string) => {
    setPRole(newRole);
    if (newRole === 'Batsman' || newRole === 'Batter') {
      if (!pBattingStyle) setPBattingStyle('Right-Handed Batsman');
    } else if (newRole === 'Bowler') {
      const arm = pBowlingArm || 'Right-arm';
      const cat = pBowlingCategory || 'Fast Bowler';
      const validOpts = getBowlingActionOptions(arm, cat);
      if (!validOpts.includes(pBowlingAction)) {
        setPBowlingAction(validOpts[0]);
      }
      if (!pBattingStyle) setPBattingStyle('Right-Handed Batsman');
    } else if (newRole === 'All-Rounder') {
      if (!pBattingStyle) setPBattingStyle('Right-Handed Batsman');
      const arm = pBowlingArm || 'Right-arm';
      const cat = pBowlingCategory || 'Fast Bowler';
      const validOpts = getBowlingActionOptions(arm, cat);
      if (!validOpts.includes(pBowlingAction)) {
        setPBowlingAction(validOpts[0]);
      }
    } else if (newRole === 'Wicket Keeper') {
      if (!pBattingStyle) setPBattingStyle('Right-Handed Batsman');
      if (!pKeeperSpec) setPKeeperSpec('Wicket Keeper Batsman');
    }
  };

  const handleBowlingArmChange = (newArm: string) => {
    setPBowlingArm(newArm);
    const validOpts = getBowlingActionOptions(newArm, pBowlingCategory);
    if (!validOpts.includes(pBowlingAction)) {
      setPBowlingAction(validOpts[0]);
    }
  };

  const handleBowlingCategoryChange = (newCat: string) => {
    setPBowlingCategory(newCat);
    const validOpts = getBowlingActionOptions(pBowlingArm, newCat);
    if (!validOpts.includes(pBowlingAction)) {
      setPBowlingAction(validOpts[0]);
    }
  };

  // 2. TEAM REGISTRATION STATE
  const [teamName, setTeamName] = useState<string>('');
  const [coachName, setCoachName] = useState<string>('');
  const [coachEmail, setCoachEmail] = useState<string>('');
  const [coachMobile, setCoachMobile] = useState<string>('');
  const [coachAadhaar, setCoachAadhaar] = useState<string>('');
  const [teamTaluk, setTeamTaluk] = useState<string>('Virudhunagar');
  const [teamCustomTaluk, setTeamCustomTaluk] = useState<string>('');
  const [squadPlayerName, setSquadPlayerName] = useState<string>('');
  const [squadPlayerEmail, setSquadPlayerEmail] = useState<string>('');
  const [squadPlayerPhone, setSquadPlayerPhone] = useState<string>('');
  const [squadPlayerAadhaar, setSquadPlayerAadhaar] = useState<string>('');
  const [squadPlayerRole, setSquadPlayerRole] = useState<string>('Batter');
  const [players, setPlayers] = useState<SquadPlayer[]>([]);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [teamAgreed, setTeamAgreed] = useState<boolean>(true);
  const [squadSearchResults, setSquadSearchResults] = useState<Array<{ id: string; associationPlayerId?: string | null; name: string; email: string; role?: string; photo?: string | null; existingTeam?: string | null; verified?: boolean }>>([]);
  const [isSearchingSquadPlayer, setIsSearchingSquadPlayer] = useState<boolean>(false);
  const [squadSearchDone, setSquadSearchDone] = useState<boolean>(false);
  const [selectedRegisteredEmail, setSelectedRegisteredEmail] = useState<string | null>(null);
  const [selectedSquadProfile, setSelectedSquadProfile] = useState<{
    id: string;
    name: string;
    email: string;
    phone: string;
    aadhaar_masked: string | null;
    aadhaar_verified: boolean;
    role: string;
  } | null>(null);
  const [squadLookupStatus, setSquadLookupStatus] = useState<'idle' | 'searching' | 'ready' | 'not_found' | 'not_verified' | 'duplicate' | 'error'>('idle');
  const [squadLookupError, setSquadLookupError] = useState<string | null>(null);
  const [squadDropdownOpen, setSquadDropdownOpen] = useState<boolean>(false);
  const [highlightedSquadIdx, setHighlightedSquadIdx] = useState<number>(-1);
  const [squadSearchRetryTick, setSquadSearchRetryTick] = useState<number>(0);
  const lookupTokenRef = React.useRef<string | null>(null);
  const squadLookupBoxRef = React.useRef<any>(null);

  const getOrFetchLookupToken = async (): Promise<string | null> => {
    if (getAuthToken()) return null; // JWT Authorization header will be sent automatically
    if (lookupTokenRef.current) return lookupTokenRef.current;
    try {
      const res = await ScorerApi.getLookupSession();
      if (res?.lookupToken) {
        lookupTokenRef.current = res.lookupToken;
        return res.lookupToken;
      }
    } catch {}
    return null;
  };

  const handleSelectRegisteredPlayer = async (rawEmail: string) => {
    const cleanEmail = String(rawEmail || '').trim().toLowerCase();
    setSquadPlayerEmail(cleanEmail);
    setSquadDropdownOpen(false);
    setHighlightedSquadIdx(-1);

    // Case D: Duplicate player check
    const isDuplicate = players.some(
      (p) => p.email.toLowerCase() === cleanEmail && p.id !== editingPlayerId
    );
    if (isDuplicate) {
      setSelectedRegisteredEmail(null);
      setSelectedSquadProfile(null);
      setSquadLookupStatus('duplicate');
      setSquadLookupError('This player has already been added to your squad.');
      setFieldErrors((prev) => ({
        ...prev,
        squadPlayerEmail: 'This player has already been added to your squad.'
      }));
      return;
    }

    setIsSearchingSquadPlayer(true);
    setSquadLookupStatus('searching');
    setSquadLookupError(null);
    try {
      const token = await getOrFetchLookupToken();
      const res = await PlayerApi.getProfileByEmail(cleanEmail, token);
      if (!res?.success || !res?.player) {
        const msg = res?.message || 'Player account not found. Please ask the player to register first.';
        setSelectedRegisteredEmail(null);
        setSelectedSquadProfile(null);
        setSquadLookupStatus(res?.code === 'NOT_VERIFIED' ? 'not_verified' : 'not_found');
        setSquadLookupError(msg);
        setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: msg }));
        return;
      }
      const p = res.player;
      const dupId = players.some((x) => x.player_id && x.player_id === p.id && x.id !== editingPlayerId);
      if (dupId) {
        setSelectedRegisteredEmail(null);
        setSelectedSquadProfile(null);
        setSquadLookupStatus('duplicate');
        setSquadLookupError('This player has already been added to your squad.');
        setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: 'This player has already been added to your squad.' }));
        return;
      }
      setSelectedRegisteredEmail(cleanEmail);
      setSelectedSquadProfile(p);
      setSquadPlayerName(String(p.name || '').toUpperCase());
      setSquadPlayerPhone(p.phone ? formatPhone(String(p.phone)) : '');
      setSquadPlayerAadhaar(p.aadhaar_masked || (p.aadhaar_verified ? 'XXXX XXXX Verified' : 'Not provided'));
      if (p.role) setSquadPlayerRole(String(p.role));
      setSquadSearchResults([]);
      setSquadSearchDone(false);
      setSquadLookupStatus('ready');
      setSquadLookupError(null);
      setFieldErrors((prev) => ({
        ...prev,
        squadPlayerName: undefined,
        squadPlayerEmail: undefined,
        squadPlayerPhone: undefined,
        squadPlayerAadhaar: undefined,
      }));
    } catch (err: any) {
      const msg = err?.message || 'Failed to retrieve player profile. Please check your connection.';
      const lower = msg.toLowerCase();
      if (lower.includes('not verified')) {
        setSquadLookupStatus('not_verified');
      } else if (lower.includes('not found') || lower.includes('register first')) {
        setSquadLookupStatus('not_found');
      } else {
        setSquadLookupStatus('error');
      }
      setSquadLookupError(msg);
      setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: msg }));
    } finally {
      setIsSearchingSquadPlayer(false);
    }
  };

  // Close autocomplete dropdown on outside click (Web)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !squadDropdownOpen) return;
    const onDocMouseDown = (ev: MouseEvent) => {
      const node = squadLookupBoxRef.current;
      if (node && typeof node.contains === 'function' && !node.contains(ev.target)) {
        setSquadDropdownOpen(false);
        setHighlightedSquadIdx(-1);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [squadDropdownOpen]);

  // Debounced autocomplete search (min 3 chars, 280ms debounce, AbortController)
  useEffect(() => {
    const q = squadPlayerEmail.trim().toLowerCase();
    if (activeRole !== 'TEAM' || q.length < 3 || (selectedRegisteredEmail && q === selectedRegisteredEmail)) {
      setSquadSearchResults([]);
      setSquadSearchDone(false);
      setIsSearchingSquadPlayer(false);
      setSquadDropdownOpen(false);
      if (q.length < 3 && squadLookupStatus !== 'idle') {
        setSquadLookupStatus('idle');
        setSquadLookupError(null);
      }
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setIsSearchingSquadPlayer(true);
    setSquadLookupStatus('searching');
    setSquadLookupError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await PlayerApi.searchByEmail(q, controller.signal);
        if (cancelled) return;
        const list = Array.isArray(res?.players) ? res.players.slice(0, 5) : [];
        setSquadSearchResults(list);
        setSquadSearchDone(true);
        setHighlightedSquadIdx(list.length > 0 ? 0 : -1);

        if (list.length === 0) {
          setSquadDropdownOpen(false);
          setSquadLookupStatus('not_found');
          const msg = 'Player account not found. Please ask the player to register first.';
          setSquadLookupError(msg);
          setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: msg }));
        } else {
          setSquadDropdownOpen(true);
          setSquadLookupStatus('idle');
          setFieldErrors((prev) => ({
            ...prev,
            squadPlayerEmail: prev.squadPlayerEmail?.includes('not found') ? undefined : prev.squadPlayerEmail
          }));
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setSquadSearchResults([]);
        setSquadSearchDone(false);
        setSquadDropdownOpen(false);
        setSquadLookupStatus('error');
        setSquadLookupError(err?.message || 'Unable to search registered players. Please retry.');
      } finally {
        if (!cancelled) setIsSearchingSquadPlayer(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeRole, squadPlayerEmail, selectedRegisteredEmail, squadSearchRetryTick]);

  // 3. SCORER REGISTRATION STATE
  const [sName, setSName] = useState<string>('');
  const [sEmail, setSEmail] = useState<string>('');
  const [sMobile, setSMobile] = useState<string>('');
  const [sTaluk, setSTaluk] = useState<string>('Virudhunagar');
  const [sCustomTaluk, setSCustomTaluk] = useState<string>('');
  const [sLevel, setSLevel] = useState<string>('District Certified');
  const [sAgreed, setSAgreed] = useState<boolean>(true);

  // 4. UMPIRE REGISTRATION STATE
  const [uName, setUName] = useState<string>('');
  const [uEmail, setUEmail] = useState<string>('');
  const [uMobile, setUMobile] = useState<string>('');
  const [uDob, setUDob] = useState<string>('');
  const [uGender, setUGender] = useState<string>('Male');
  const [uExperience, setUExperience] = useState<string>('');
  const [uYearsOfExperience, setUYearsOfExperience] = useState<string>('');
  const [uQualification, setUQualification] = useState<string>('District Certified Umpire');
  const [uAddress, setUAddress] = useState<string>('');
  const [uDistrict, setUDistrict] = useState<string>('Virudhunagar');
  const [uCustomDistrict, setUCustomDistrict] = useState<string>('');
  const [uState, setUState] = useState<string>('Tamil Nadu');
  const [uProfilePhoto, setUProfilePhoto] = useState<string>('');
  const [uCertNumber, setUCertNumber] = useState<string>('');
  const [uPrevOrg, setUPrevOrg] = useState<string>('');
  const [uSpecialization, setUSpecialization] = useState<string>('On-field Umpire');
  const [uAdditionalInfo, setUAdditionalInfo] = useState<string>('');
  const [uAgreed, setUAgreed] = useState<boolean>(true);
  const [showOptionalUmpireFields, setShowOptionalUmpireFields] = useState<boolean>(false);

  // Modal Dropdown State
  const [pickerState, setPickerState] = useState<{
    visible: boolean;
    title: string;
    options: string[];
    selectedValue: string;
    onSelect: (val: string) => void;
  } | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  const scrollViewRef = useRef<any>(null);
  const fieldViewRefs = useRef<Record<string, any>>({});
  const setFieldRef = (key: string) => (el: any) => {
    fieldViewRefs.current[key] = el;
  };

  const scrollToField = (fieldKey?: string) => {
    if (!fieldKey) return;
    const target = fieldViewRefs.current[fieldKey] as any;
    if (!target) return;
    if (Platform.OS === 'web' && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const scrollNode = scrollViewRef.current as any;
    if (scrollNode && typeof target.measureLayout === 'function') {
      target.measureLayout(
        scrollNode,
        (_x: number, y: number) => {
          scrollViewRef.current?.scrollTo({ y: Math.max(0, y - 90), animated: true });
        },
        () => {}
      );
    }
  };

  const warnAndScroll = (title: string, message: string, fieldKey?: string) => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (fieldKey) {
      setTimeout(() => scrollToField(fieldKey), 80);
    }
    showWarning(title, message).then(() => {
      if (fieldKey) {
        setTimeout(() => scrollToField(fieldKey), 150);
        setTimeout(() => scrollToField(fieldKey), 350);
      }
    });
  };

  const getPlayerPreVerificationMissingDetails = (): Array<{ label: string; key: string }> => {
    if (activeRole !== 'PLAYER') return [];
    const missing: Array<{ label: string; key: string }> = [];
    if (!validateName(pName, 'Player Full Name').isValid) missing.push({ label: 'Player Full Name', key: 'name' });
    if (!validatePhone(pMobile, 'Phone Number').isValid) missing.push({ label: 'Phone Number (10 digits)', key: 'mobile' });
    if (!pDob.trim()) missing.push({ label: 'Date of Birth', key: 'dob' });
    if (!pPlaceOfBirth.trim() || processTalukInput(pPlaceOfBirth, 'Place of birth').error) missing.push({ label: 'Place of Birth', key: 'placeOfBirth' });
    if (!validateAadhaar(pAadhaar).isValid) missing.push({ label: 'Aadhaar Number (12 digits)', key: 'aadhaar' });
    if (Platform.OS === 'web' && (!pPhoto || fieldErrors.photo)) missing.push({ label: 'Valid Passport Photo', key: 'photo' });
    if (!validateClubOrAcademyName(pClub).isValid) missing.push({ label: 'Club / School / College', key: 'club' });
    if (!validateName(pFatherName, 'Father Name').isValid) missing.push({ label: "Father's Name", key: 'fatherName' });
    if (!validateAddress(pAddress).isValid) missing.push({ label: 'Address', key: 'address' });
    if (!validateDeclarationPlace(pDeclarationPlace).isValid || !validateDeclarationDate(pDeclarationDate).isValid) {
      missing.push({ label: 'Declaration (Place, Date & Agreement)', key: 'declarationPlace' });
    } else if (!pAgreed) {
      missing.push({ label: 'Declaration (Place, Date & Agreement)', key: 'agree' });
    }
    return missing;
  };

  const getPlayerPreVerificationMissing = (): string[] =>
    getPlayerPreVerificationMissingDetails().map((m) => m.label);

  const preVerificationMissingCount = getPlayerPreVerificationMissing().length;

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      activeRole !== 'PLAYER' ||
      isEmailVerified ||
      inAppBrowser.isInApp ||
      playerVerificationMethod !== 'NONE' ||
      preVerificationMissingCount > 0 ||
      !getGoogleWebClientId()
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (mailboxGoogleBtnRef.current) {
        renderGoogleSignInButton(mailboxGoogleBtnRef.current as HTMLElement, {
          nonce: googleNonceRef.current,
          text: 'continue_with',
          onCredential: handleGoogleCredential,
          onError: (friendlyMsg) => setGoogleAuthError(friendlyMsg),
        });
      }
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRole, adminMode, isEmailVerified, inAppBrowser.isInApp, playerVerificationMethod, preVerificationMissingCount]);

  const validateEmailValue = (val: string, label: string = 'Email address'): string | null => {
    const res = validateEmail(val, `${label} is required.`);
    if (!res.isValid) {
      return res.error || `${label} is invalid.`;
    }
    return null;
  };

  const validateEmailOnType = (val: string, label: string = 'Email address'): string | undefined => {
    if (!val || !val.trim()) return undefined;
    // Do not show error while user is still typing their username or before clicking a quick domain
    if (!val.includes('@') || val.endsWith('@')) {
      return undefined;
    }
    const res = validateEmail(val, `${label} is required.`);
    if (!res.isValid) {
      return res.error || `${label} is invalid.`;
    }
    return undefined;
  };

  const validatePasswordValue = (val: string): string | null => {
    const res = validatePassword(val);
    if (!res.isValid) {
      return res.error || 'Password must be at least 8 characters, with 1 uppercase letter, 1 special character, and 2 numbers.';
    }
    return null;
  };

  const validateNameValue = (val: string, label: string = 'Name'): string | null => {
    const res = validateName(val, label);
    if (!res.isValid) {
      return res.error || `${label} is invalid.`;
    }
    return null;
  };

  const validateTeamNameValue = (val: string, label: string = 'Team Name'): string | null => {
    const res = validateTeamName(val, label);
    if (!res.isValid) {
      return res.error || `${label} is invalid.`;
    }
    return null;
  };

  const validateExperienceValue = (val: string, label: string = 'Umpire Experience'): string | null => {
    const res = validateExperience(val, label);
    if (!res.isValid) {
      return res.error || `${label} is invalid.`;
    }
    return null;
  };

  const validateMobileValue = (val: string): string | null => {
    const res = validatePhone(val, 'Mobile Number');
    return res.isValid ? null : (res.error || 'Mobile number is required.');
  };

  const getTargetEmail = (): string => {
    if (activeRole === 'PLAYER') return pEmail.trim().toLowerCase();
    if (activeRole === 'TEAM') return coachEmail.trim().toLowerCase();
    if (activeRole === 'SCORER') return sEmail.trim().toLowerCase();
    return uEmail.trim().toLowerCase();
  };

  const setTargetEmail = (val: string) => {
    const clean = val.trim();
    if (activeRole === 'PLAYER') setPEmail(clean);
    else if (activeRole === 'TEAM') setCoachEmail(clean);
    else if (activeRole === 'SCORER') setSEmail(clean);
    else setUEmail(clean);
  };

  const getTargetName = (): string => {
    if (activeRole === 'PLAYER') return pName.trim();
    if (activeRole === 'TEAM') return coachName.trim();
    if (activeRole === 'SCORER') return sName.trim();
    return uName.trim();
  };

  const switchRole = (role: RegistrationRole) => {
    setActiveRole(role);
    if (!adminMode && Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `/register/${role.toLowerCase()}?initialRole=${role}`);
    }
    setFieldErrors({});
    setOtpSent(false);
    setOtpCode('');
    if (!adminMode) setIsEmailVerified(false);
    setIsOtpModalVisible(false);
    setOtpModalError(null);
    setOtpModalSuccess(null);
    setPassword('');
    setConfirmPassword('');
    setStatusMessage(null);
    setStatusType(null);
  };

  // Quick fill / one-click clear helper for demo/testing registration across all 4 roles
  const handleDemoFill = () => {
    setFieldErrors({});
    setStatusMessage(null);
    setStatusType(null);

    if (isDemoFilled) {
      setPassword('');
      setConfirmPassword('');
      setIsEmailVerified(false);
      setOtpCode('');

      if (activeRole === 'PLAYER') {
        setPName('');
        setPEmail('');
        setPMobile('');
        setPAadhaar('');
        setPRole('Batsman');
        setPCategory('Senior Men');
        setPTaluk('Virudhunagar');
        setPBattingStyle('Right-Handed Batsman');
        setPClub('');
        setPFatherName('');
        setPDob('');
        setPAge('');
        setPPlaceOfBirth('');
        setPAddress('');
        setPOccupationType('STUDYING');
        setPStudyingInstitution('');
        setPStudyLevel('COLLEGE');
        setPBranchYearSec('');
        setPClassSection('');
        setPWorkingInstitution('');
        setPDeclarationPlace('');
        setPPhoto('');
        setPAgreed(false);
      } else if (activeRole === 'TEAM') {
        setTeamName('');
        setCoachName('');
        setCoachEmail('');
        setCoachMobile('');
        setCoachAadhaar('');
        setTeamTaluk('Virudhunagar');
        setPlayers([]);
        setTeamAgreed(false);
        setIsSampleSquadFilled(false);
      } else if (activeRole === 'SCORER') {
        setSName('');
        setSEmail('');
        setSMobile('');
        setSTaluk('Virudhunagar');
        setSLevel('District Certified');
        setSAgreed(false);
      } else if (activeRole === 'UMPIRE') {
        setUName('');
        setUEmail('');
        setUMobile('');
        setUDob('');
        setUGender('Male');
        setUExperience('');
        setUYearsOfExperience('');
        setUQualification('District Certified Umpire');
        setUDistrict('Virudhunagar');
        setUState('Tamil Nadu');
        setUSpecialization('On-field Umpire');
        setUAgreed(false);
      }

      setIsDemoFilled(false);
      setStatusMessage('🧹 Demo data cleared.');
      setStatusType('success');
      return;
    }

    const demoPass = 'test1234'; // ggignore
    setPassword(demoPass);
    setConfirmPassword(demoPass);
    setIsEmailVerified(false);
    setOtpCode('');

    if (activeRole === 'PLAYER') {
      setPName('M. SARAVANAN');
      setPEmail('saravanan.r@strikerscc.org');
      setPMobile('9876543210');
      setPAadhaar('5432 9876 1234');
      setPRole('Batsman');
      setPCategory('Senior Men');
      setPTaluk('Virudhunagar');
      setPBattingStyle('Right-Handed Batsman');
      setPClub('VIRUDHUNAGAR STRIKERS CRICKET CLUB');
      setPFatherName('R. MURUGAN');
      setPDob('15/05/2004');
      setPAge('22');
      setPPlaceOfBirth('VIRUDHUNAGAR');
      setPAddress('12, Gandhi Nagar, Near Kamarajar Stadium, Virudhunagar, 626001');
      setPOccupationType('STUDYING');
      setPStudyingInstitution('VHNSN COLLEGE VIRUDHUNAGAR');
      setPStudyLevel('COLLEGE');
      setPBranchYearSec('BSC COMPUTER SCIENCE III YEAR A');
      setPBatterHand('RH');
      setPBatterPosition('TOP_ORDER');
      setPBowlerHand('RH');
      setPBowlerType('MEDIUM');
      setPIsWicketKeeper(false);
      setPDeclarationPlace('VIRUDHUNAGAR');
      setPDeclarationDate(getTodayYyyyMmDd());
      setPAgreed(true);
      setStatusMessage('⚡ Demo Player form filled for preview! Clicking "Send Verification OTP" will clear demo data.');
      setStatusType('success');
    } else if (activeRole === 'TEAM') {
      setTeamName('Virudhunagar Super Strikers CC');
      setCoachName('Coach Murugan');
      setCoachEmail('coach.murugan@strikerscc.org');
      setCoachMobile('9842112345');
      setCoachAadhaar('5432 9876 1234');
      setTeamTaluk('Virudhunagar');
      const squad: SquadPlayer[] = SAMPLE_15_SQUAD.map((item, idx) => ({
        id: `sample-${idx + 1}-${Date.now()}`,
        name: item.name,
        email: item.email,
        role: item.role,
        phone: `98421${String(10000 + idx + 1).slice(-5)}`,
        mobile: `98421${String(10000 + idx + 1).slice(-5)}`,
        aadhaar: `5432 9876 ${String(1000 + idx + 1)}`
      }));
      setPlayers(squad);
      setIsSampleSquadFilled(true);
      setTeamAgreed(true);
      setStatusMessage('⚡ Demo Team & 15 Squad Players filled! Click "✕ Clear Demo" to reset.');
      setStatusType('success');
    } else if (activeRole === 'SCORER') {
      setSName('Ramesh Kumar');
      setSEmail('ramesh.scorer@cfvd.org');
      setSMobile('9876543211');
      setSTaluk('Virudhunagar');
      setSLevel('District Certified');
      setSAgreed(true);
      setStatusMessage('⚡ Demo Official Scorer filled! Click "✕ Clear Demo" to reset.');
      setStatusType('success');
    } else if (activeRole === 'UMPIRE') {
      setUName('Sundaram');
      setUEmail('sundaram.umpire@cfvd.org');
      setUMobile('9876543212');
      setUDob('1985-05-15');
      setUGender('Male');
      setUExperience('10');
      setUYearsOfExperience('10');
      setUQualification('District Certified Umpire');
      setUDistrict('Virudhunagar');
      setUState('Tamil Nadu');
      setUSpecialization('On-field Umpire');
      setUAgreed(true);
      setStatusMessage('⚡ Demo Official Umpire filled! Click "✕ Clear Demo" to reset.');
      setStatusType('success');
    }
    setIsDemoFilled(true);
  };

  // Step 1: Send Email Verification OTP
  const handleSendEmailOtp = async (customEmail?: string, customName?: string) => {
    setStatusMessage(null);
    setStatusType(null);
    setOtpModalError(null);
    setOtpModalSuccess(null);

    const email = (customEmail || popupEmail || getTargetEmail()).trim().toLowerCase();
    const name = (customName || getTargetName()).trim();

    // If Team Registration, validate Team Name
    if (activeRole === 'TEAM') {
      const teamNameErr = validateTeamNameValue(teamName, 'Team Name');
      if (teamNameErr) {
        setFieldErrors((prev) => ({ ...prev, teamName: teamNameErr }));
        warnAndScroll('Validation Error', teamNameErr, 'teamName');
        return;
      }
    }

    const nameErr = validateNameValue(name, activeRole === 'TEAM' ? 'Official Name' : 'Full Name');
    const emailErr = validateEmailValue(email, activeRole === 'TEAM' ? 'Official Email Address' : 'Email Address');

    const errs: Record<string, string> = {};
    if (nameErr) errs.name = nameErr;
    if (emailErr) errs.email = emailErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstKey = Object.keys(errs)[0];
      const firstErr = nameErr || emailErr;
      setStatusMessage(firstErr || 'Please correct the errors before proceeding.');
      setStatusType('error');
      setOtpModalError(firstErr || null);
      warnAndScroll('Validation Error', firstErr || 'Please correct the highlighted validation errors.', firstKey);
      return;
    }

    // Check duplicate existence across ALL roles before requesting OTP
    setIsSendingOtp(true);
    try {
      const checkRes = await ScorerApi.checkRegistrationExists({
        role: activeRole,
        email,
        name,
        teamName: activeRole === 'TEAM' ? teamName.trim() : undefined
      });
      if (checkRes?.exists) {
        setIsSendingOtp(false);
        setIsOtpModalVisible(false);
        const existMsg = checkRes.message || `${activeRole === 'TEAM' ? 'Team or Coach' : activeRole} with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        setOtpModalError(existMsg);
        await showError('Already Registered', existMsg);
        return;
      }
    } catch (err: any) {
      setIsSendingOtp(false);
      setIsOtpModalVisible(false);
      const existMsg = err?.message || `${activeRole === 'TEAM' ? 'Team or Coach' : activeRole} with email "${email}" is already registered. Please login directly.`;
      setStatusMessage(existMsg);
      setStatusType('error');
      setOtpModalError(existMsg);
      await showError(
        err?.status === 409 || err?.message?.toLowerCase().includes('already') || err?.message?.toLowerCase().includes('registered')
          ? 'Already Registered'
          : 'Registration Check Failed',
        existMsg
      );
      return;
    }

    setTargetEmail(email);
    setPopupEmail(email);

    setStatusMessage(`Sending verification code to ${email}...`);
    setStatusType('info');

    try {
      await ScorerApi.sendRegistrationOtp(
        email,
        name,
        activeRole,
        activeRole === 'TEAM' ? teamName.trim() : undefined,
        turnstileToken || undefined
      );
      setOtpSent(true);
      setResendCooldown(30);
      const okMsg = `✓ Verification code sent to ${email}! Enter the 6-digit code below.`;
      setStatusMessage(okMsg);
      setStatusType('success');
      setOtpModalSuccess(okMsg);
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to send OTP. Please check email address and try again.';
      setStatusMessage(errMsg);
      setStatusType('error');
      setOtpModalError(errMsg);
      setIsOtpModalVisible(false);
      showError('Already Registered', errMsg);
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Open Cricket OTP Popup Modal
  const openOtpModal = async (triggerSend: boolean = true) => {
    if (isDemoFilled) {
      handleDemoFill(); // Clears all demo data
      showWarning('Demo Data Cleared', 'Demo preview has been cleared. Please enter your real details and then verify your email.');
      return;
    }

    setStatusMessage(null);
    setStatusType(null);
    setOtpModalError(null);
    setOtpModalSuccess(null);

    const email = getTargetEmail();
    const name = getTargetName();

    // If Team Registration, validate Team Name
    if (activeRole === 'TEAM') {
      const teamNameErr = validateTeamNameValue(teamName, 'Team Name');
      if (teamNameErr) {
        setFieldErrors((prev) => ({ ...prev, teamName: teamNameErr }));
        showWarning('Validation Error', teamNameErr);
        return;
      }
    }

    const nameErr = validateNameValue(name, activeRole === 'TEAM' ? 'Official Name' : 'Full Name');
    const emailErr = validateEmailValue(email, activeRole === 'TEAM' ? 'Official Email Address' : 'Email Address');

    const errs: Record<string, string> = {};
    if (nameErr) errs.name = nameErr;
    if (emailErr) errs.email = emailErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstErr = nameErr || emailErr || 'Please correct errors before verifying email.';
      showWarning('Validation Error', firstErr);
      return;
    }

    // Check if already registered across ALL roles before opening popup modal or sending OTP
    setIsSendingOtp(true);
    try {
      const checkRes = await ScorerApi.checkRegistrationExists({
        role: activeRole,
        email,
        name,
        teamName: activeRole === 'TEAM' ? teamName.trim() : undefined
      });

      if (checkRes?.exists) {
        setIsSendingOtp(false);
        setIsOtpModalVisible(false);
        const existMsg = checkRes.message || `${activeRole === 'TEAM' ? 'Team or Coach' : activeRole} with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Already Registered', existMsg);
        return;
      }
    } catch (err: any) {
      setIsSendingOtp(false);
      setIsOtpModalVisible(false);
      const existMsg = err?.message || `${activeRole === 'TEAM' ? 'Team or Coach' : activeRole} with email "${email}" is already registered. Please login directly.`;
      setStatusMessage(existMsg);
      setStatusType('error');
      await showError(
        err?.status === 409 || err?.message?.toLowerCase().includes('already') || err?.message?.toLowerCase().includes('registered')
          ? 'Already Registered'
          : 'Registration Check Failed',
        existMsg
      );
      return;
    } finally {
      setIsSendingOtp(false);
    }

    setPopupEmail(email);
    setOtpModalError(null);
    setOtpModalSuccess(null);
    setIsOtpModalVisible(true);

    if (triggerSend && !otpSent) {
      await handleSendEmailOtp(email, name);
    }
  };

  // Step 2: Verify Email OTP
  const handleVerifyEmailOtp = async () => {
    setStatusMessage(null);
    setStatusType(null);
    setOtpModalError(null);
    setOtpModalSuccess(null);

    const email = (popupEmail || getTargetEmail()).trim().toLowerCase();
    const cleanOtp = otpCode.trim();

    if (!cleanOtp) {
      const msg = 'Please enter the 6-digit OTP code.';
      setStatusMessage(msg);
      setStatusType('error');
      setOtpModalError(msg);
      return;
    }

    setIsVerifyingOtp(true);
    try {
      await ScorerApi.verifyRegistrationOtp(email, cleanOtp);
      setIsEmailVerified(true);
      const okMsg = '✓ Email verified successfully! You may now set your password.';
      setStatusMessage(okMsg);
      setStatusType('success');
      setOtpModalSuccess(okMsg);
      setTimeout(() => {
        setIsOtpModalVisible(false);
      }, 1000);
    } catch (err: any) {
      const errMsg = err?.message || 'Invalid or expired OTP code.';
      setStatusMessage(errMsg);
      setStatusType('error');
      setOtpModalError(errMsg);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // 1. Submit Player Registration
  const handlePlayerSubmit = async () => {
    setStatusMessage(null);
    setStatusType(null);

    const name = normalizeSpaces(pName);
    const email = pEmail.trim().toLowerCase();
    const mobile = pMobile.trim();
    const cleanPhone = mobile.replace(/\D/g, '');
    const cleanAadhaar = pAadhaar.trim().replace(/\D/g, '');
    const targetTaluk = pTaluk === 'Other' ? pCustomTaluk.trim() : pTaluk;

    const nameErr = validateNameValue(name, 'Player Full Name');
    const emailErr = validateEmailValue(email, 'Player Email Address');
    const phoneRes = validatePhone(mobile, 'Player Phone Number');
    const mobileErr = phoneRes.isValid ? null : phoneRes.error;
    const aadhaarRes = validateAadhaar(pAadhaar);
    const aadhaarErr = aadhaarRes.isValid ? null : aadhaarRes.error;
    let talukErr: string | null = null;
    if (pTaluk === 'Other' && !targetTaluk) talukErr = 'Please enter your Taluk name.';

    const errs: Record<string, string> = {};
    if (nameErr) errs.name = nameErr;
    if (adminMode && emailErr) errs.email = emailErr;
    if (mobileErr) errs.mobile = mobileErr;
    if (aadhaarErr) errs.aadhaar = aadhaarErr;
    if (Platform.OS === 'web' && !pPhoto) {
      errs.photo = 'Please upload a valid solo human passport photo in Section 2.';
    }
    if (talukErr) errs.taluk = talukErr;
    const fatherNameRes = validateName(pFatherName, 'Father Name');
    if (!fatherNameRes.isValid) errs.fatherName = fatherNameRes.error || 'Father Name is required.';
    if (!pDob.trim()) errs.dob = 'Date of Birth is required.';
    else if (!pAge || Number(pAge) < 5) errs.dob = 'Player must be at least 5 years old.';
    if (!pPlaceOfBirth.trim()) errs.placeOfBirth = 'Place of Birth is required.';
    const clubRes = validateClubOrAcademyName(pClub);
    if (!clubRes.isValid) errs.club = clubRes.error || 'Club / School / College / Academy name is required.';
    const addressRes = validateAddress(pAddress);
    if (!addressRes.isValid) errs.address = addressRes.error || 'Address for Communication is required.';

    if (pOccupationType === 'STUDYING') {
      const studyInstRes = validateStudyingInstitution(pStudyingInstitution);
      if (!studyInstRes.isValid) errs.studyingInstitution = studyInstRes.error || 'School or College name is required.';
      const studyLvlRes = validateStudyLevel(pStudyLevel);
      if (!studyLvlRes.isValid) errs.studyLevel = studyLvlRes.error || 'Please select either COLLEGE or SCHOOL.';
      if (pStudyLevel === 'COLLEGE') {
        const branchRes = validateStudyBranchOrClass(pBranchYearSec, 'COLLEGE');
        if (!branchRes.isValid) errs.branchYearSec = branchRes.error || 'Branch, Year and Section is required.';
      } else if (pStudyLevel === 'SCHOOL') {
        const classRes = validateStudyBranchOrClass(pClassSection, 'SCHOOL');
        if (!classRes.isValid) errs.classSection = classRes.error || 'Class and Section is required.';
      }
    } else if (pOccupationType === 'WORKING') {
      const workInstRes = validateWorkingInstitution(pWorkingInstitution);
      if (!workInstRes.isValid) errs.workingInstitution = workInstRes.error || 'Institution / Bank / Government Office name is required.';
    }
    const declPlaceRes = validateDeclarationPlace(pDeclarationPlace);
    if (!declPlaceRes.isValid) errs.declarationPlace = declPlaceRes.error || 'Declaration Place is required.';
    const declDateRes = validateDeclarationDate(pDeclarationDate);
    if (!declDateRes.isValid) errs.declarationDate = declDateRes.error || 'Declaration Date is required.';

    if (!pAgreed) {
      errs.agree = 'Please accept the declaration to submit player registration.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstKey = Object.keys(errs)[0];
      const firstErr = Object.values(errs)[0];
      warnAndScroll('Validation Error', firstErr || 'Please correct the highlighted validation errors.', firstKey);
      return;
    }

    if (emailErr) {
      setFieldErrors((prev) => ({ ...prev, email: emailErr }));
      warnAndScroll('Validation Error', emailErr, 'email');
      return;
    }

    const parsedAgeNum = Number(pAge.trim());
    const isMinorPlayer = !Number.isNaN(parsedAgeNum) && parsedAgeNum > 0 && parsedAgeNum < 18;
    if (isMinorPlayer && !guardianConsent) {
      warnAndScroll('Guardian Consent Required', 'Players under 18 require parent/guardian consent before submitting registration.', 'guardianConsent');
      return;
    }

    const passResult = validatePassword(password);
    if (!passResult.isValid) {
      setFieldErrors((prev) => ({ ...prev, password: passResult.error }));
      warnAndScroll('Password Error', passResult.error || 'Please enter a valid password.', 'password');
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
      warnAndScroll('Password Error', 'Passwords do not match. Please verify your confirm password.', 'confirmPassword');
      return;
    }
    if (!pAgreed) {
      setFieldErrors((prev) => ({ ...prev, agree: 'Please accept the declaration to submit player registration.' }));
      warnAndScroll('Declaration Required', 'Please accept the declaration to submit player registration.', 'agree');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Creating Player Account...');
    setStatusType('info');

    try {
      const isBatsman = pRole === 'Batsman' || pRole === 'Batter';
      const isBowler = pRole === 'Bowler';
      const isAllRounder = pRole === 'All-Rounder';
      const isWicketKeeper = pRole === 'Wicket Keeper';
      const isOtherOrBatsman = !isBowler && !isAllRounder && !isWicketKeeper;

      let computedBowlingStyle = 'N/A';
      if (isBowler || isAllRounder) {
        computedBowlingStyle = pBowlingAction || `${pBowlingArm} ${pBowlingCategory}`;
      } else if (isBatsman || isOtherOrBatsman) {
        computedBowlingStyle = `N/A (${pRole})`;
      } else if (isWicketKeeper) {
        computedBowlingStyle = `N/A (${pKeeperSpec})`;
      }

      const playerPayload = {
        name,
        email,
        password,
        mobile: cleanPhone,
        phone: cleanPhone,
        aadhaar: cleanAadhaar,
        aadhaarNumber: cleanAadhaar,
        role: pRole,
        category: pCategory,
        taluk: targetTaluk,
        battingStyle: pBattingStyle,
        bowlingStyle: computedBowlingStyle,
        bowlingArm: (isBowler || isAllRounder) ? pBowlingArm : undefined,
        bowlingCategory: (isBowler || isAllRounder) ? pBowlingCategory : undefined,
        bowlingAction: (isBowler || isAllRounder) ? pBowlingAction : undefined,
        clubChoice: normalizeSpaces(pClub),
        teamId: pTeamId || undefined,
        fatherName: normalizeSpaces(pFatherName),
        dateOfBirth: pDob.trim(),
        age: pAge.trim(),
        placeOfBirth: pPlaceOfBirth.trim(),
        address: normalizeAddress(pAddress),
        occupationType: pOccupationType,
        workingInstitution: pOccupationType === 'WORKING' ? normalizeSpaces(pWorkingInstitution) : '',
        studyingInstitution: pOccupationType === 'STUDYING' ? normalizeSpaces(pStudyingInstitution) : '',
        studyLevel: pOccupationType === 'STUDYING' ? pStudyLevel : '',
        branchYearSec: pOccupationType === 'STUDYING' && pStudyLevel === 'COLLEGE' ? normalizeSpaces(pBranchYearSec) : '',
        classSection: pOccupationType === 'STUDYING' && pStudyLevel === 'SCHOOL' ? normalizeSpaces(pClassSection) : '',
        batterHand: pBatterHand,
        batterPosition: pBatterPosition,
        bowlerHand: pBowlerHand,
        bowlerType: pBowlerType,
        isWicketKeeper: pIsWicketKeeper,
        isCaptain: pIsCaptain,
        aadhaarCardImage: pAadhaarCardImage || undefined,
        bonafideCertificateImage: pOccupationType === 'STUDYING' ? (pBonafideImage || undefined) : undefined,
        offerLetterImage: pOccupationType === 'WORKING' ? (pOfferLetterImage || undefined) : undefined,
        declarationPlace: normalizeSpaces(pDeclarationPlace),
        declarationDate: getTodayYyyyMmDd(),
        declarationAgreed: pAgreed,
        photo: pPhoto || undefined,
        clientFaceAnalysis: pPhotoClientAnalysis || undefined,
        otp: googleVerificationToken ? undefined : otpCode.trim(),
        googleVerificationToken: googleVerificationToken || undefined,
        googleConsent: Boolean(googleVerificationToken),
        guardianConsent: isMinorPlayer ? guardianConsent : undefined,
        turnstileToken: turnstileTokenRef.current || undefined
      };

      const resp = adminMode
        ? await adminApi.createUser({ ...playerPayload, role: 'PLAYER', playingRole: pRole, status: 'ACTIVE' })
        : await ScorerApi.registerPlayer(playerPayload);
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);

      setIsLoading(false);
      setStatusMessage(resp?.message || (adminMode ? '✓ Player Account Created!' : '✓ Player Account Created! You can now log in.'));
      setStatusType('success');

      await showSuccess(
        'Registration Submitted!',
        adminMode
          ? `Player ${name} created successfully.`
          : `Welcome ${name}! Your player registration has been submitted for Admin approval. Once approved, you will be added to ${pClub || 'your selected team'}.`,
        2600
      );
      if (adminMode) {
        onAdminSuccess?.();
      } else {
        navigate('Login', { initialRole: 'PLAYER' });
      }
    } catch (err: any) {
      setIsLoading(false);
      setStatusMessage(err?.message || 'Player registration failed. Please try again.');
      setStatusType('error');
    }
  };

  // 2. Team Squad Helpers & Submission
  const handleAddPlayer = async () => {
    setStatusMessage(null);
    setStatusType(null);

    const email = squadPlayerEmail.trim().toLowerCase();
    const role = squadPlayerRole.trim() || 'Batter';
    const emailErr = validateEmailValue(email, 'Squad Player Email');
    if (emailErr) {
      setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: emailErr }));
      showWarning('Invalid Email', emailErr);
      return;
    }

    if (coachEmail.trim() && email === coachEmail.trim().toLowerCase()) {
      const msg = 'Player email cannot be identical to Coach Email.';
      setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: msg }));
      showWarning('Squad Player Error', msg);
      return;
    }

    if (players.some((p) => p.email.toLowerCase() === email && p.id !== editingPlayerId)) {
      const msg = 'This player has already been added to your squad.';
      setSquadLookupStatus('duplicate');
      setSquadLookupError(msg);
      setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: msg }));
      showWarning('Duplicate Player', msg);
      return;
    }

    // Must be an already-selected verified profile (or retrieve & validate via authorized endpoint)
    let profile = selectedSquadProfile;
    if (!profile || profile.email.toLowerCase() !== email) {
      await handleSelectRegisteredPlayer(email);
      return;
    }

    if (editingPlayerId) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === editingPlayerId
            ? {
                ...p,
                player_id: profile!.id,
                name: profile!.name,
                email: profile!.email,
                role,
                phone: profile!.phone,
                mobile: profile!.phone,
                aadhaar: profile!.aadhaar_masked || ''
              }
            : p
        )
      );
      setEditingPlayerId(null);
      setStatusMessage(`✓ Updated ${profile.name} (${role}) in squad!`);
    } else {
      const newPlayer: SquadPlayer = {
        id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
        player_id: profile.id,
        name: profile.name,
        email: profile.email,
        role,
        phone: profile.phone,
        mobile: profile.phone,
        aadhaar: profile.aadhaar_masked || ''
      };
      setPlayers((prev) => [...prev, newPlayer]);
      setStatusMessage(`✓ Verified & Added ${profile.name} (${role}) to squad! (${players.length + 1} players in squad)`);
    }

    setSquadPlayerName('');
    setSquadPlayerEmail('');
    setSquadPlayerPhone('');
    setSquadPlayerAadhaar('');
    setSquadPlayerRole('Batter');
    setSelectedRegisteredEmail(null);
    setSelectedSquadProfile(null);
    setSquadSearchResults([]);
    setSquadSearchDone(false);
    setSquadDropdownOpen(false);
    setSquadLookupStatus('idle');
    setSquadLookupError(null);
    setFieldErrors((prev) => ({ ...prev, squad: undefined, squadPlayerName: undefined, squadPlayerEmail: undefined, squadPlayerPhone: undefined, squadPlayerAadhaar: undefined }));
    setStatusType('info');
  };

  const handleEditPlayer = (player: SquadPlayer) => {
    setEditingPlayerId(player.id);
    setSquadPlayerName(player.name);
    setSquadPlayerEmail(player.email);
    setSquadPlayerPhone(player.phone || player.mobile || '');
    setSquadPlayerAadhaar(player.aadhaar || '');
    setSquadPlayerRole(player.role);
    setSelectedRegisteredEmail(player.email.toLowerCase());
    setSelectedSquadProfile({
      id: player.player_id || player.id,
      name: player.name,
      email: player.email.toLowerCase(),
      phone: player.phone || player.mobile || '',
      aadhaar_masked: player.aadhaar || null,
      aadhaar_verified: Boolean(player.aadhaar),
      role: player.role
    });
    setSquadLookupStatus('ready');
    setSquadLookupError(null);
    setSquadSearchResults([]);
    setSquadSearchDone(false);
    setFieldErrors((prev) => ({ ...prev, squadPlayerName: undefined, squadPlayerEmail: undefined, squadPlayerPhone: undefined, squadPlayerAadhaar: undefined }));
  };

  const handleCancelEdit = () => {
    setEditingPlayerId(null);
    setSquadPlayerName('');
    setSquadPlayerEmail('');
    setSquadPlayerPhone('');
    setSquadPlayerAadhaar('');
    setSquadPlayerRole('Batter');
    setSelectedRegisteredEmail(null);
    setSelectedSquadProfile(null);
    setSquadLookupStatus('idle');
    setSquadLookupError(null);
    setSquadSearchResults([]);
    setSquadSearchDone(false);
    setSquadDropdownOpen(false);
    setFieldErrors((prev) => ({ ...prev, squadPlayerName: undefined, squadPlayerEmail: undefined, squadPlayerPhone: undefined, squadPlayerAadhaar: undefined }));
  };

  const handleRemovePlayer = (id: string) => {
    if (editingPlayerId === id) handleCancelEdit();
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAutoFillSampleSquad = () => {
    if (isSampleSquadFilled && players.length > 0) {
      setPlayers([]);
      setIsSampleSquadFilled(false);
      setStatusMessage('🧹 Sample squad cleared.');
      setStatusType('success');
      return;
    }

    if (!teamName.trim()) setTeamName('Virudhunagar Strikers Cricket Club');
    if (!coachName.trim()) setCoachName('S. Murugan (NIS Certified Coach)');
    if (!coachEmail.trim()) setCoachEmail('coach.murugan@strikerscc.org');
    if (!coachMobile.trim()) setCoachMobile('9842112345');
    if (!coachAadhaar.trim()) setCoachAadhaar('5432 9876 1234');

    const squad: SquadPlayer[] = SAMPLE_15_SQUAD.map((item, idx) => ({
      id: `sample-${idx + 1}-${Date.now()}`,
      name: item.name,
      email: item.email,
      role: item.role,
      phone: `98421${String(10000 + idx + 1).slice(-5)}`,
      mobile: `98421${String(10000 + idx + 1).slice(-5)}`,
      aadhaar: `5432 9876 ${String(1000 + idx + 1)}`
    }));

    setPlayers(squad);
    setIsSampleSquadFilled(true);
    setStatusMessage('⚡ Sample squad loaded! Click "✕ Clear Squad" to remove.');
    setStatusType('success');
  };

  const handleTeamSubmit = async () => {
    setStatusMessage(null);
    setStatusType(null);

    const targetTaluk = teamTaluk === 'Other' ? teamCustomTaluk.trim() : teamTaluk;

    const teamNameErr = validateTeamNameValue(teamName, 'Team Name');
    const coachNameErr = coachName.trim() ? validateNameValue(coachName, 'Official Name') : null;
    const coachEmailErr = coachEmail.trim() ? validateEmailValue(coachEmail, 'Official Email Address') : null;
    const coachPhoneRes = coachMobile.trim() ? validatePhone(coachMobile, 'Official Phone Number') : { isValid: true, error: null };
    const coachMobileErr = coachPhoneRes.isValid ? null : coachPhoneRes.error;
    const coachAadhaarRes = coachAadhaar.trim() ? validateAadhaar(coachAadhaar) : { isValid: true, error: null };
    const coachAadhaarErr = coachAadhaarRes.isValid ? null : coachAadhaarRes.error;

    let talukErr: string | null = null;
    if (teamTaluk === 'Other' && !targetTaluk) talukErr = 'Please enter your team Taluk name.';

    const errs: Record<string, string> = {};
    if (teamNameErr) errs.teamName = teamNameErr;
    if (coachNameErr) errs.name = coachNameErr;
    if (coachEmailErr) errs.email = coachEmailErr;
    if (coachMobileErr) errs.coachMobile = coachMobileErr;
    if (coachAadhaarErr) errs.coachAadhaar = coachAadhaarErr;
    if (talukErr) errs.taluk = talukErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstKey = Object.keys(errs)[0];
      const firstErr = Object.values(errs)[0];
      warnAndScroll('Validation Error', firstErr || 'Please correct the highlighted validation errors.', firstKey);
      return;
    }

    // Check if team name or coach email is already registered before submitting
    try {
      const checkRes = await ScorerApi.checkTeamExists(teamName.trim(), coachEmail.trim());
      if (checkRes?.exists) {
        const existMsg = checkRes.message || `Team "${teamName.trim()}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Team Already Registered', existMsg);
        return;
      }
    } catch (err: any) {
      if (err?.status === 409 || err?.message?.toLowerCase().includes('already') || err?.message?.toLowerCase().includes('registered')) {
        const existMsg = err?.message || `Team "${teamName.trim()}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Team Already Registered', existMsg);
        return;
      }
    }

    const passResult = validatePassword(password);
    if (!passResult.isValid) {
      setFieldErrors((prev) => ({ ...prev, password: passResult.error }));
      warnAndScroll('Password Error', passResult.error || 'Please enter a valid password.', 'password');
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
      warnAndScroll('Password Error', 'Passwords do not match. Please verify your confirm password.', 'confirmPassword');
      return;
    }
    if (!teamAgreed) {
      setFieldErrors((prev) => ({ ...prev, agree: 'Please accept the team declaration.' }));
      warnAndScroll('Declaration Required', 'Please accept the team declaration.', 'agree');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Registering Team and Coach account...');
    setStatusType('info');

    try {
      const teamPayload = {
        teamName: teamName.trim(),
        coachName: coachName.trim() || undefined,
        coachEmail: coachEmail.trim().toLowerCase() || undefined,
        coachPhone: coachMobile.trim().replace(/\D/g, '') || undefined,
        coachMobile: coachMobile.trim().replace(/\D/g, '') || undefined,
        coachAadhaar: coachAadhaar.trim().replace(/\D/g, '') || undefined,
        password,
        taluk: targetTaluk,
        city: 'Virudhunagar',
        players: [],
        turnstileToken: turnstileTokenRef.current || undefined
      };

      const resp = adminMode
        ? await adminApi.createTeam({
            name: teamPayload.teamName,
            shortName: teamPayload.teamName.slice(0, 3).toUpperCase(),
            coachName: teamPayload.coachName,
            coachEmail: teamPayload.coachEmail,
            coachPhone: teamPayload.coachPhone,
            coachMobile: teamPayload.coachMobile,
            coachAadhaar: teamPayload.coachAadhaar,
            password: teamPayload.password,
            city: teamPayload.city,
            taluk: teamPayload.taluk,
            players: teamPayload.players
          })
        : await ScorerApi.registerTeam(teamPayload);

      setIsLoading(false);
      if (adminMode) {
        await showSuccess('Team Created!', `Team "${teamName.trim()}" and squad added successfully.`, 1800);
        onAdminSuccess?.();
        return;
      }
      const teamNotice = `Team "${teamName.trim()}" registration is PENDING Admin approval.\nOnce approved by District Administrator, Coach ${coachName} can log in with password.`;
      setStatusMessage(resp?.message || teamNotice);
      setStatusType('success');

      await showSuccess('Registration Request Submitted!', teamNotice, 2500);
      setPendingApprovalData({
        name: `${teamName.trim()} (Coach: ${coachName.trim()})`,
        email: coachEmail.trim().toLowerCase(),
        role: 'Club & Institution Team',
        certificationLevel: `${players.length} Squad Players`,
        taluk: targetTaluk
      });
      setShowApprovalPendingModal(true);
    } catch (err: any) {
      setIsLoading(false);
      setStatusMessage(err?.message || 'Team registration failed. Please try again.');
      setStatusType('error');
    }
  };

  // 3. Submit Scorer Registration
  const handleScorerSubmit = async () => {
    setStatusMessage(null);
    setStatusType(null);

    const name = sName.trim();
    const email = sEmail.trim().toLowerCase();
    const mobile = sMobile.trim();
    const targetTaluk = sTaluk === 'Other' ? sCustomTaluk.trim() : sTaluk;

    const nameErr = validateNameValue(name, 'Scorer Full Name');
    const emailErr = validateEmailValue(email, 'Official Scorer Email');
    const mobileErr = validateMobileValue(mobile);
    let talukErr: string | null = null;
    if (sTaluk === 'Other' && !targetTaluk) talukErr = 'Please enter your Taluk name.';

    const errs: Record<string, string> = {};
    if (nameErr) errs.name = nameErr;
    if (emailErr) errs.email = emailErr;
    if (mobileErr) errs.mobile = mobileErr;
    if (talukErr) errs.taluk = talukErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstKey = Object.keys(errs)[0];
      const firstErr = Object.values(errs)[0];
      warnAndScroll('Validation Error', firstErr || 'Please correct the highlighted validation errors.', firstKey);
      return;
    }

    // Check if scorer is already registered before OTP or submit
    try {
      const checkRes = await ScorerApi.checkRegistrationExists({
        role: 'SCORER',
        email,
        name
      });
      if (checkRes?.exists) {
        const existMsg = checkRes.message || `Official Scorer with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Already Registered', existMsg);
        return;
      }
    } catch (err: any) {
      if (err?.status === 409 || err?.message?.toLowerCase().includes('already') || err?.message?.toLowerCase().includes('registered')) {
        const existMsg = err?.message || `Official Scorer with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Already Registered', existMsg);
        return;
      }
    }

    const passResult = validatePassword(password);
    if (!passResult.isValid) {
      setFieldErrors((prev) => ({ ...prev, password: passResult.error }));
      warnAndScroll('Password Error', passResult.error || 'Please enter a valid password.', 'password');
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
      warnAndScroll('Password Error', 'Passwords do not match. Please verify your confirm password.', 'confirmPassword');
      return;
    }
    if (!sAgreed) {
      setFieldErrors((prev) => ({ ...prev, agree: 'Please accept the declaration to proceed.' }));
      warnAndScroll('Declaration Required', 'Please accept the declaration to proceed.', 'agree');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Registering Official Scorer...');
    setStatusType('info');

    try {
      const scorerPayload = {
        name,
        email,
        password,
        mobile,
        taluk: targetTaluk,
        certificationLevel: sLevel,
        otp: otpCode.trim(),
        turnstileToken: turnstileTokenRef.current || undefined
      };
      const resp = adminMode
        ? await adminApi.createUser({ ...scorerPayload, role: 'SCORER', status: 'ACTIVE' })
        : await ScorerApi.registerScorer(scorerPayload);

      setIsLoading(false);
      if (adminMode) {
        await showSuccess('Scorer Added!', `Scorer ${name} created successfully.`, 1800);
        onAdminSuccess?.();
        return;
      }
      const scorerNotice = `Welcome ${name}! Your scorer registration request is PENDING Admin approval.\nOnce approved by District Administrator, you can log in with your credentials.`;
      setStatusMessage(resp?.message || scorerNotice);
      setStatusType('success');

      setPendingApprovalData({
        name,
        email,
        role: 'Official Scorer',
        certificationLevel: sLevel,
        taluk: targetTaluk
      });
      setShowApprovalPendingModal(true);
    } catch (err: any) {
      setIsLoading(false);
      setStatusMessage(err?.message || 'Scorer registration failed. Please try again.');
      setStatusType('error');
    }
  };

  // 4. Submit Umpire Registration
  const handleUmpireSubmit = async () => {
    setStatusMessage(null);
    setStatusType(null);

    const name = uName.trim();
    const email = uEmail.trim().toLowerCase();
    const targetDistrict = uDistrict === 'Other' ? uCustomDistrict.trim() : uDistrict;

    const nameErr = validateNameValue(name, 'Umpire Full Name');
    const emailErr = validateEmailValue(email, 'Official Umpire Email');
    const mobileErr = validateMobileValue(uMobile);
    const expErr = validateExperienceValue(uExperience, 'Umpire Experience');
    let distErr: string | null = null;
    if (uDistrict === 'Other' && !targetDistrict) distErr = 'Please specify your District name.';

    const errs: Record<string, string> = {};
    if (nameErr) errs.name = nameErr;
    if (emailErr) errs.email = emailErr;
    if (mobileErr) errs.mobile = mobileErr;
    if (expErr) errs.experience = expErr;
    if (distErr) errs.district = distErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstKey = Object.keys(errs)[0];
      const firstErr = Object.values(errs)[0];
      warnAndScroll('Validation Error', firstErr || 'Please correct the highlighted validation errors.', firstKey);
      return;
    }

    // Check if umpire is already registered before OTP or submit
    try {
      const checkRes = await ScorerApi.checkRegistrationExists({
        role: 'UMPIRE',
        email,
        name
      });
      if (checkRes?.exists) {
        const existMsg = checkRes.message || `Official Umpire with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Already Registered', existMsg);
        return;
      }
    } catch (err: any) {
      if (err?.status === 409 || err?.message?.toLowerCase().includes('already') || err?.message?.toLowerCase().includes('registered')) {
        const existMsg = err?.message || `Official Umpire with email "${email}" is already registered. Please login directly.`;
        setStatusMessage(existMsg);
        setStatusType('error');
        await showError('Already Registered', existMsg);
        return;
      }
    }

    const passResult = validatePassword(password);
    if (!passResult.isValid) {
      setFieldErrors((prev) => ({ ...prev, password: passResult.error }));
      warnAndScroll('Password Error', passResult.error || 'Please enter a valid password.', 'password');
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
      warnAndScroll('Password Error', 'Passwords do not match. Please verify your confirm password.', 'confirmPassword');
      return;
    }
    if (!uAgreed) {
      setFieldErrors((prev) => ({ ...prev, agree: 'Please accept the declaration to proceed.' }));
      warnAndScroll('Declaration Required', 'Please accept the declaration to proceed.', 'agree');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Submitting Official Umpire Registration...');
    setStatusType('info');

    try {
      const umpirePayload = {
        name,
        email,
        mobile: uMobile.trim().replace(/\D/g, '') || undefined,
        password,
        experience: uExperience.trim(),
        experienceYears: uYearsOfExperience.trim() ? parseInt(uYearsOfExperience.trim(), 10) : undefined,
        qualification: uQualification,
        certificationNumber: uCertNumber.trim() || undefined,
        previousOrganization: uPrevOrg.trim() || undefined,
        specialization: uSpecialization,
        district: targetDistrict,
        state: uState.trim(),
        taluk: targetDistrict,
        profilePhoto: uProfilePhoto.trim() || undefined,
        additionalInfo: uAdditionalInfo.trim() || undefined,
        otp: otpCode.trim(),
        turnstileToken: turnstileTokenRef.current || undefined
      };
      const resp = adminMode
        ? await adminApi.createUser({ ...umpirePayload, role: 'UMPIRE', status: 'ACTIVE' })
        : await ScorerApi.registerUmpire(umpirePayload);

      setIsLoading(false);
      if (adminMode) {
        await showSuccess('Umpire Added!', `Umpire ${name} created successfully.`, 1800);
        onAdminSuccess?.();
        return;
      }
      const umpireNotice = `Welcome ${name}!\nYour Umpire Registration is PENDING Admin approval.\nOnce approved by District Administrator, you can log in with your credentials.`;
      setStatusMessage(resp?.message || umpireNotice);
      setStatusType('success');

      setPendingApprovalData({
        name,
        email,
        role: 'Official Umpire',
        certificationLevel: uQualification,
        taluk: targetDistrict
      });
      setShowApprovalPendingModal(true);
    } catch (err: any) {
      setIsLoading(false);
      setStatusMessage(err?.message || 'Umpire registration failed. Please try again.');
      setStatusType('error');
    }
  };


  // Shared document image upload helper (Bonafide Certificate / Offer Letter)
  const renderDocumentUploadField = (
    label: string,
    buttonText: string,
    value: string,
    onChange: (uri: string) => void
  ) => (
    <View style={{ marginTop: 6, gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {Platform.OS === 'web' ? (
          <label
            style={{
              backgroundColor: '#1e3a8a',
              color: '#ffffff',
              padding: '8px 14px',
              borderRadius: 7,
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-block'
            }}
          >
            {value ? `Change ${buttonText}` : `Upload ${buttonText}`}
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e: any) => {
                const file = e.target?.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onChange(reader.result);
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>
        ) : (
          <TouchableOpacity
            onPress={async () => {
              const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 0.7,
                base64: true
              });
              if (!res.canceled && res.assets?.[0]) {
                const asset = res.assets[0];
                onChange(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
              }
            }}
            style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 7 }}
          >
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
              {value ? `Change ${buttonText}` : `Upload ${buttonText}`}
            </Text>
          </TouchableOpacity>
        )}
        {Boolean(value) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Image
              source={{ uri: value }}
              style={{ width: 64, height: 42, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1' }}
            />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#166534' }}>✓ Uploaded</Text>
          </View>
        )}
      </View>
    </View>
  );

  // Render Email (for Player) and Password Box (Direct submit without OTP)
  const renderVerificationAndPasswordBlock = () => {
    const isPlayerSelfReg = activeRole === 'PLAYER';
    const missingItems: string[] = [];
    const firstMissingKey: string | undefined = undefined;

    return (
      <View ref={setFieldRef('emailVerification')} style={styles.verifBox}>
        <View style={styles.sectionHeaderBox}>
          <Text style={styles.sectionHeaderText}>🔐 ACCOUNT CREDENTIALS &amp; PASSWORD SETUP</Text>
        </View>

        {isPlayerSelfReg && (
          <View ref={setFieldRef('email')} style={{ marginBottom: 10 }}>
            <Text style={styles.label}>Player Email Address *</Text>
            <TextInput
              style={[styles.input, fieldErrors.email && styles.inputError]}
              value={pEmail}
              onChangeText={(val) => {
                const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                setPEmail(sanitized);
                const err = validateEmailOnType(sanitized, 'Player Email Address');
                setFieldErrors((prev) => ({ ...prev, email: err }));
              }}
              onBlur={() => {
                if (pEmail) {
                  const err = validateEmailValue(pEmail, 'Player Email Address');
                  setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                }
              }}
              placeholder="e.g. athilingam3336@gmail.com"
              onKeyPress={preventSpaceKey}
              keyboardType="email-address"
              autoComplete="email"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              accessibilityLabel="Player email address"
            />
            <EmailDomainSuggestions
              value={pEmail}
              onSelectDomain={(completed) => {
                setPEmail(completed);
                const err = validateEmailValue(completed, 'Player Email Address');
                setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
              }}
            />
            {fieldErrors.email ? (
              <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.email}</Text>
            ) : null}
          </View>
        )}

        {!adminMode && (
          <TurnstileWidget key={turnstileKey} onToken={setTurnstileToken} />
        )}

        {false && (
          isPlayerSelfReg ? (
            <View>
              {playerVerificationMethod === 'NONE' ? (
              <View style={{ padding: 10, borderRadius: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1' }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', marginBottom: 8 }}>
                  How would you like to verify your email?
                </Text>

                {missingItems.length > 0 && (
                  <View style={{ padding: 10, borderRadius: 6, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', marginBottom: 10 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#92400e', marginBottom: 2 }}>
                      🔒 Complete Sections 1–5 &amp; Photo Upload to unlock email verification:
                    </Text>
                    <Text style={{ fontSize: 11.5, color: '#78350f', lineHeight: 16 }}>
                      Remaining: {missingItems.join(', ')}.
                    </Text>
                  </View>
                )}

                <View style={{ gap: 10 }}>
                  {/* 1st Position (Primary): Continue with Google */}
                  <View style={{
                    padding: 12,
                    borderRadius: 10,
                    backgroundColor: '#eff6ff',
                    borderWidth: 1.5,
                    borderColor: '#2563eb',
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1e40af' }}>
                        Quick &amp; Easy – No manual OTP entry
                      </Text>
                      <View style={{ backgroundColor: '#2563eb', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#ffffff', letterSpacing: 0.3 }}>
                          RECOMMENDED
                        </Text>
                      </View>
                    </View>

                    {missingItems.length > 0 ? (
                      <TouchableOpacity
                        style={{ backgroundColor: '#dbeafe', borderWidth: 1, borderColor: '#93c5fd', borderRadius: 8, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', opacity: 0.8 }}
                        onPress={() => warnAndScroll('Complete Details First', `Please complete: ${missingItems.join(', ')}`, firstMissingKey)}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#1e3a8a' }}>
                          🔵 Continue with Google
                        </Text>
                      </TouchableOpacity>
                    ) : Platform.OS === 'web' && !inAppBrowser.isInApp && isGoogleAuthAvailableOnPlatform() ? (
                      <View style={{ minHeight: 46, justifyContent: 'center', alignItems: 'flex-start' }}>
                        <div ref={mailboxGoogleBtnRef} />
                      </View>
                    ) : inAppBrowser.isInApp ? (
                      <View style={{ padding: 8, borderRadius: 6, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d' }}>
                        <Text style={{ fontSize: 11.5, color: '#92400e', fontWeight: '600' }}>
                          🌐 Open in Chrome / Safari to use Continue with Google, or choose Verify with Email OTP below.
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* 2nd Position (Fallback): Normal Outline Button for Email OTP */}
                  <TouchableOpacity
                    style={[
                      {
                        backgroundColor: '#ffffff',
                        borderWidth: 1,
                        borderColor: '#94a3b8',
                        borderRadius: 8,
                        paddingVertical: 10,
                        paddingHorizontal: 16,
                        alignItems: 'center',
                      },
                      missingItems.length > 0 && { opacity: 0.55 }
                    ]}
                    onPress={() => {
                      if (missingItems.length > 0) {
                        warnAndScroll('Complete Details First', `Please complete: ${missingItems.join(', ')}`, firstMissingKey);
                        return;
                      }
                      setPlayerVerificationMethod('OTP');
                      setGoogleAuthError(null);
                    }}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#334155' }}>
                      📧 Verify with Email OTP
                    </Text>
                  </TouchableOpacity>
                </View>
                {googleAuthError ? (
                  <Text style={{ fontSize: 11.5, color: '#dc2626', fontWeight: '600', marginTop: 8 }}>
                    ⚠️ {googleAuthError}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={styles.label}>Player Email Address *</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setPlayerVerificationMethod('NONE');
                      setOtpSent(false);
                      setOtpCode('');
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1d4ed8' }}>← Switch Method</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={[styles.input, fieldErrors.email && styles.inputError]}
                  value={pEmail}
                  onChangeText={(val) => {
                    const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                    setPEmail(sanitized);
                    if (otpSent) {
                      setOtpSent(false);
                      setOtpCode('');
                    }
                    const err = validateEmailOnType(sanitized, 'Player Email Address');
                    setFieldErrors((prev) => ({ ...prev, email: err }));
                  }}
                  onBlur={() => {
                    if (pEmail) {
                      const err = validateEmailValue(pEmail, 'Player Email Address');
                      setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                    }
                  }}
                  placeholder="e.g. athilingam3336@gmail.com"
                  onKeyPress={preventSpaceKey}
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  accessibilityLabel="Player email address"
                />
                <EmailDomainSuggestions
                  value={pEmail}
                  onSelectDomain={(completed) => {
                    setPEmail(completed);
                    if (otpSent) {
                      setOtpSent(false);
                      setOtpCode('');
                    }
                    const err = validateEmailValue(completed, 'Player Email Address');
                    setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                  }}
                />
                {fieldErrors.email ? (
                  <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.email}</Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.actionBtn, (isSendingOtp || resendCooldown > 0) && styles.btnDisabled]}
                  onPress={() => openOtpModal(true)}
                  disabled={isSendingOtp || resendCooldown > 0}
                >
                  {isSendingOtp ? (
                    <ActivityIndicator color="#000000" size="small" />
                  ) : (
                    <Text style={styles.actionText}>
                      {resendCooldown > 0
                        ? `Resend OTP in ${resendCooldown}s`
                        : otpSent
                        ? '🏏 Resend 6-Digit OTP'
                        : '📧 Send OTP'}
                    </Text>
                  )}
                </TouchableOpacity>

                {otpSent && (
                  <View style={{ marginTop: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.input, { flex: 1, textAlign: 'center', letterSpacing: 4, fontWeight: 'bold', fontSize: 14, marginBottom: 0 }]}
                        placeholder="Enter 6-digit OTP"
                        placeholderTextColor="#94a3b8"
                        value={otpCode}
                        onChangeText={(v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6))}
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                      <TouchableOpacity
                        style={[styles.verifyBtn, isVerifyingOtp && styles.btnDisabled]}
                        onPress={handleVerifyEmailOtp}
                        disabled={isVerifyingOtp}
                      >
                        {isVerifyingOtp ? (
                          <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                          <Text style={styles.verifyBtnText}>Verify OTP</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}
            </View>
          ) : (
            <View>
              <Text style={styles.verifHelpText}>
                Click below to send a 6-digit verification code to your email address before creating your password.
              </Text>

              <TouchableOpacity
                style={[styles.actionBtn, isSendingOtp && styles.btnDisabled]}
                onPress={() => openOtpModal(true)}
                disabled={isSendingOtp}
              >
                {isSendingOtp ? (
                  <ActivityIndicator color="#000000" size="small" />
                ) : (
                  <Text style={styles.actionText}>
                    {otpSent ? '🏏 Resend / Enter OTP in Popup' : '🏏 Send Verification OTP to Email'}
                  </Text>
                )}
              </TouchableOpacity>

              {otpSent && (
                <View style={{ marginTop: 6 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, textAlign: 'center', letterSpacing: 4, fontWeight: 'bold', fontSize: 14, marginBottom: 0 }]}
                      placeholder="123456"
                      placeholderTextColor="#94a3b8"
                      value={otpCode}
                      onChangeText={setOtpCode}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                    <TouchableOpacity
                      style={[styles.verifyBtn, isVerifyingOtp && styles.btnDisabled]}
                      onPress={handleVerifyEmailOtp}
                      disabled={isVerifyingOtp}
                    >
                      {isVerifyingOtp ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.verifyBtnText}>Verify OTP</Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.verifyBtn, { backgroundColor: '#1e293b' }]}
                      onPress={() => openOtpModal(false)}
                    >
                      <Text style={[styles.verifyBtnText, { color: '#eab308' }]}>Popup</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )
        )}

        {isEmailVerified && (
          <View style={{ marginTop: 6 }}>
            <FormRow isMobile={isMobile}>
              <View ref={setFieldRef('password')} style={{ flex: 1 }}>
                <Text style={styles.label}>Account Password *</Text>
                <View style={[styles.passwordContainer, fieldErrors.password && styles.inputError]}>
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={(val) => {
                      setPassword(val);
                      const res = validatePassword(val);
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: res.isValid ? undefined : res.error,
                        confirmPassword: confirmPassword && val !== confirmPassword ? 'Passwords do not match.' : (val === confirmPassword ? undefined : prev.confirmPassword)
                      }));
                    }}
                    secureTextEntry={!showPassword}
                    placeholder="Enter password (e.g. User12@26)"
                    placeholderTextColor="#94a3b8"
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                    <Text style={styles.toggleText}>{showPassword ? '👁️' : '🔒'}</Text>
                  </TouchableOpacity>
                </View>
                {fieldErrors.password && (
                  <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.password}</Text>
                )}
              </View>

              <View ref={setFieldRef('confirmPassword')} style={{ flex: 1 }}>
                <Text style={styles.label}>Confirm Password *</Text>
                <TextInput
                  style={[styles.input, { marginBottom: 0 }, fieldErrors.confirmPassword && styles.inputError]}
                  value={confirmPassword}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    setFieldErrors((prev) => ({
                      ...prev,
                      confirmPassword: val === password ? undefined : 'Passwords do not match.'
                    }));
                  }}
                  secureTextEntry={!showPassword}
                  placeholder="Re-enter password"
                  placeholderTextColor="#94a3b8"
                />
                {fieldErrors.confirmPassword && (
                  <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.confirmPassword}</Text>
                )}
              </View>
            </FormRow>

            {activeRole === 'PLAYER' && !Number.isNaN(Number(pAge.trim())) && Number(pAge.trim()) > 0 && Number(pAge.trim()) < 18 && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 8,
                  padding: 8,
                  borderRadius: 6,
                  backgroundColor: guardianConsent ? '#f0fdf4' : '#fffbeb',
                  borderWidth: 1,
                  borderColor: guardianConsent ? '#86efac' : '#fcd34d',
                }}
                onPress={() => setGuardianConsent(!guardianConsent)}
                activeOpacity={0.8}
              >
                <Text style={{ fontSize: 16 }}>{guardianConsent ? '☑️' : '⬜'}</Text>
                <Text style={{ flex: 1, fontSize: 11.5, color: '#1e293b', fontWeight: '600', lineHeight: 16 }}>
                  Parent / Guardian Consent *: Because the player is under 18, I confirm a parent or legal guardian consents to this registration and email verification.
                </Text>
              </TouchableOpacity>
            )}

            {/* Password Validation Requirements Pill Box */}
            <View style={{ marginTop: 8, padding: 8, backgroundColor: '#f8fafc', borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0' }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                🔒 Password Rules (Required for Login & Register):
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: password.length >= 8 ? '#dcfce7' : '#ffffff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: password.length >= 8 ? '#86efac' : '#cbd5e1' }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: password.length >= 8 ? '#15803d' : '#64748b' }}>
                    {password.length >= 8 ? '✓' : '○'} Min 8 Characters
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: /[A-Z]/.test(password) ? '#dcfce7' : '#ffffff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: /[A-Z]/.test(password) ? '#86efac' : '#cbd5e1' }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: /[A-Z]/.test(password) ? '#15803d' : '#64748b' }}>
                    {/[A-Z]/.test(password) ? '✓' : '○'} 1 Uppercase (A-Z)
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: ((password.match(/[^A-Za-z0-9\s]/g) || []).length >= 1) ? '#dcfce7' : '#ffffff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: ((password.match(/[^A-Za-z0-9\s]/g) || []).length >= 1) ? '#86efac' : '#cbd5e1' }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: ((password.match(/[^A-Za-z0-9\s]/g) || []).length >= 1) ? '#15803d' : '#64748b' }}>
                    {((password.match(/[^A-Za-z0-9\s]/g) || []).length >= 1) ? '✓' : '○'} 1 Special Char (e.g. !@#$)
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: ((password.match(/[0-9]/g) || []).length >= 2) ? '#dcfce7' : '#ffffff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: ((password.match(/[0-9]/g) || []).length >= 2) ? '#86efac' : '#cbd5e1' }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: ((password.match(/[0-9]/g) || []).length >= 2) ? '#15803d' : '#64748b' }}>
                    {((password.match(/[0-9]/g) || []).length >= 2) ? '✓' : '○'} 2 Numbers (0-9)
                  </Text>
                </View>
                {confirmPassword ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: (password && password === confirmPassword) ? '#dcfce7' : '#fef2f2', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: (password && password === confirmPassword) ? '#86efac' : '#fca5a5' }}>
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: (password && password === confirmPassword) ? '#15803d' : '#dc2626' }}>
                      {(password && password === confirmPassword) ? '✓' : '✗'} Passwords Match
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        )}
      </View>
    );
  };

  const isBatsman = pRole === 'Batsman' || pRole === 'Batter';
  const isBowler = pRole === 'Bowler';
  const isAllRounder = pRole === 'All-Rounder';
  const isWicketKeeper = pRole === 'Wicket Keeper';
  const isOtherOrBatsman = !isBowler && !isAllRounder && !isWicketKeeper;

  return (
    <PickerContext.Provider value={openPicker}>
      <View style={styles.container}>
        {/* Sleek Minimal Corner Exit Action (Desktop floating; Mobile in-flow above header so it never overlaps text) */}
        {isDesktop && (
          <TouchableOpacity
            onPress={() => (onExit ? onExit() : navigate('Home'))}
            style={styles.cornerExitBtn}
            activeOpacity={0.8}
          >
            <Text style={styles.cornerExitText}>← Exit to Main</Text>
          </TouchableOpacity>
        )}

        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={true}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={true}
          nestedScrollEnabled={true}
          bounces={true}
          alwaysBounceVertical={true}
        >
          {/* Main Layout Split Wrapper: Left Branding (Second Image) + Right Registration Form */}
          {!isDesktop && (
            <TouchableOpacity
              onPress={() => (onExit ? onExit() : navigate('Home'))}
              style={[styles.cornerExitBtn, { position: 'relative', top: 0, left: 0, alignSelf: 'flex-start', marginLeft: 14, marginTop: 10, marginBottom: 4 }]}
              activeOpacity={0.8}
            >
              <Text style={styles.cornerExitText}>← Exit to Main</Text>
            </TouchableOpacity>
          )}
          <View style={[styles.layoutSplitWrapper, isDesktop ? styles.layoutSplitDesktop : styles.layoutSplitMobile]}>

            {/* LEFT SECTION (Second Image Content: Crest + Federation Title + Association Portal Info) */}
            {isDesktop ? (
              <View style={styles.leftBrandingSection}>
                <View style={styles.leftBrandingCard}>
                  {/* Federation Crest Logo & Title matching Second Image */}
                  <View style={styles.leftLogoContainer}>
                    <Image
                      source={require('../../../assets/logo_transparent.png')}
                      style={styles.leftLogoImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.leftMainTitle}>CRICKET FEDERATION OF</Text>
                    <Text style={styles.leftMainSubtitle}>VIRUDHUNAGAR DISTRICT</Text>
                  </View>

                  <View style={styles.leftAffiliationPill}>
                    <Text style={styles.leftAffiliationText}>AFFILIATED TO TNCA</Text>
                  </View>

                  <View style={styles.leftDivider} />

                  <View style={styles.leftInfoBlock}>
                    <Text style={styles.leftInfoHeading}>Official Enrollment Portal</Text>
                    <Text style={styles.leftInfoDescription}>
                      Centralized association register for players, clubs, scorers, and certified umpire panels across Virudhunagar District.
                    </Text>

                    <View style={styles.leftFeatureList}>
                      <View style={styles.leftFeatureItem}>
                        <Text style={styles.leftFeatureIcon}>🏏</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.leftFeatureTitle}>Official District ID</Text>
                          <Text style={styles.leftFeatureSub}>TNCA league eligibility & player card</Text>
                        </View>
                      </View>

                      <View style={styles.leftFeatureItem}>
                        <Text style={styles.leftFeatureIcon}>📊</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.leftFeatureTitle}>Live Career Analytics</Text>
                          <Text style={styles.leftFeatureSub}>Ball-by-ball certified match archives</Text>
                        </View>
                      </View>

                      <View style={styles.leftFeatureItem}>
                        <Text style={styles.leftFeatureIcon}>🛡️</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.leftFeatureTitle}>Verified Accreditation</Text>
                          <Text style={styles.leftFeatureSub}>Direct Apex Executive validation</Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.leftContactBadge}>
                      <Text style={styles.leftContactLabel}>District Registration Helpdesk</Text>
                      <Text style={styles.leftContactVal}>support@cfvd.org • Official Match Centre</Text>
                    </View>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.mobileTopLogoContainer}>
                <Image
                  source={require('../../../assets/logo_transparent.png')}
                  style={styles.logo}
                  resizeMode="contain"
                />
                <Text style={styles.mainTitle}>CRICKET FEDERATION OF</Text>
                <Text style={styles.mainSubtitle}>VIRUDHUNAGAR DISTRICT</Text>
              </View>
            )}

            {/* RIGHT SECTION: Registration Fields Card */}
            <View style={styles.rightFormSection}>
              <View style={styles.card}>
                {/* Header: Title + Role Dropdown Box (replacing separate tabs) */}
                <View style={styles.cardTopRow}>
                  <View style={styles.cardTitleBlock}>
                    <Text style={styles.title}>Register Here</Text>
                  </View>

                  <View style={styles.headerRightActions}>
                    {/* <TouchableOpacity
                      style={styles.demoFillBtn}
                      activeOpacity={0.8}
                      onPress={handleDemoFill}
                    >
                      <Text style={styles.demoFillBtnText}>⚡ Demo Fill</Text>
                    </TouchableOpacity> */}

                    {/* Dropdown Box for Selecting Role */}
                    <View style={styles.roleDropdownWrapper}>
                      <Text style={styles.roleDropdownLabel}>Registration Category *</Text>
                      <TouchableOpacity
                        style={styles.roleDropdownBtn}
                        activeOpacity={0.7}
                        onPress={() =>
                          setPickerState({
                            visible: true,
                            title: 'Select Registration Category',
                            options: REGISTRATION_ROLES.map((r) => `${r.icon} ${r.label}`),
                            selectedValue: `${activeRoleObj.icon} ${activeRoleObj.label}`,
                            onSelect: (selectedStr) => {
                              const match = REGISTRATION_ROLES.find(
                                (r) => `${r.icon} ${r.label}` === selectedStr
                              );
                              if (match) switchRole(match.key);
                            }
                          })
                        }
                      >
                        <View style={styles.roleDropdownSelected}>
                          <Text style={styles.roleDropdownSelectedIcon}>{activeRoleObj.icon}</Text>
                          <Text style={styles.roleDropdownSelectedText} numberOfLines={1}>
                            {activeRoleObj.label}
                          </Text>
                        </View>
                        <Text style={styles.roleDropdownChevron}>▾</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

              {/* Status Banner */}
              {statusMessage && (
                <View
                  style={[
                    styles.statusBanner,
                    statusType === 'error' && styles.statusError,
                    statusType === 'success' && styles.statusSuccess,
                    statusType === 'info' && styles.statusInfo
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      statusType === 'error' && styles.statusTextError,
                      statusType === 'success' && styles.statusTextSuccess,
                      statusType === 'info' && styles.statusTextInfo
                    ]}
                  >
                    {statusMessage}
                  </Text>
                </View>
              )}

              {/* ========================================================= */}
              {/* 1. PLAYER FORM */}
              {/* ========================================================= */}
              {activeRole === 'PLAYER' && (
                <>
                  {/* 1. PERSONAL DETAILS */}
                  <View style={styles.sectionHeaderBox}>
                    <Text style={styles.sectionHeaderText}>🪪 1. PERSONAL DETAILS</Text>
                  </View>

                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('name')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Player Full Name *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.name && styles.inputError]}
                        value={pName}
                        onChangeText={(val) => {
                          const { value, error } = processNameInput(val, 'Player Full Name');
                          setPName(value);
                          setFieldErrors((prev) => ({ ...prev, name: error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeSpaces(pName).toUpperCase();
                          if (normalized !== pName) setPName(normalized);
                          const err = validateNameValue(normalized, 'Player Full Name');
                          setFieldErrors((prev) => ({ ...prev, name: err || undefined }));
                        }}
                        onKeyPress={(e) => preventInvalidNameKey(e, pName)}
                        placeholder="e.g. M. ATHI LINGAM"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                      />
                      {fieldErrors.name && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.name}</Text>
                      )}
                      {/* Optional Captain & Wicket Keeper selection */}
                      {(activeRole as string) === 'PLAYER' && (
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          <TouchableOpacity
                            onPress={() => setPIsCaptain(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsCaptain ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsCaptain ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsCaptain ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsCaptain ? '#0f2452' : '#475569' }}>
                              Captain (Optional)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => setPIsWicketKeeper(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsWicketKeeper ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsWicketKeeper ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsWicketKeeper ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsWicketKeeper ? '#0f2452' : '#475569' }}>
                              Wicket Keeper (Optional)
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    <View ref={setFieldRef('mobile')} style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <FontAwesome name="phone" size={13} color="#0284c7" />
                          <Text style={styles.label}>Phone Number (10 Digits) *</Text>
                        </View>
                        <Text style={{ fontSize: 10, color: pMobile.replace(/\D/g, '').length === 10 ? '#16a34a' : '#64748b', fontWeight: '700' }}>
                          {pMobile.replace(/\D/g, '').length === 10 ? '✓ 10/10 Digits' : `(${pMobile.replace(/\D/g, '').length}/10)`}
                        </Text>
                      </View>
                      <View style={[styles.dynamicInputWrap, fieldErrors.mobile ? styles.inputError : (validatePhone(pMobile).isValid ? styles.dynamicInputSuccess : null)]}>
                        <View style={styles.phonePrefixBox}>
                          <Text style={styles.phonePrefixText}>🇮🇳 +91</Text>
                        </View>
                        <TextInput
                          style={styles.dynamicInputCore}
                          value={pMobile}
                          onKeyPress={preventNonDigitKey}
                          onChange={(e: any) => {
                            if (Platform.OS === 'web' && e?.target && typeof e.target.value === 'string') {
                              const cleanedDom = formatPhone(e.target.value);
                              if (e.target.value !== cleanedDom) {
                                e.target.value = cleanedDom;
                              }
                            }
                          }}
                          onChangeText={(val) => {
                            const cleaned = formatPhone(val);
                            setPMobile(cleaned);
                            if (cleaned.length > 0 && !/^[6-9]/.test(cleaned)) {
                              setFieldErrors((prev) => ({ ...prev, mobile: 'Indian mobile number must start with 6, 7, 8, or 9.' }));
                            } else if (cleaned.length === 10) {
                              const res = validatePhone(cleaned, 'Player Phone Number');
                              setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                            } else if (/[^0-9]/.test(val)) {
                              setFieldErrors((prev) => ({ ...prev, mobile: 'Mobile number must contain digits only (0-9).' }));
                            } else {
                              setFieldErrors((prev) => ({ ...prev, mobile: undefined }));
                            }
                          }}
                          onBlur={() => {
                            const res = validatePhone(pMobile, 'Player Phone Number');
                            setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                          }}
                          placeholder="9876543210"
                          keyboardType="number-pad"
                          autoComplete="tel"
                          placeholderTextColor="#94a3b8"
                          maxLength={10}
                          accessibilityLabel="Player 10-digit phone number"
                        />
                        {validatePhone(pMobile).isValid && (
                          <View style={styles.validCheckBadge}>
                            <Text style={styles.validCheckText}>✓</Text>
                          </View>
                        )}
                      </View>
                      {fieldErrors.mobile ? (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.mobile}</Text>
                      ) : (
                        <Text style={styles.helperText}>Used for official match alerts & communication</Text>
                      )}
                    </View>

                  </FormRow>

                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('dob')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Date of Birth (DD/MM/YYYY) *</Text>
                        <TouchableOpacity
                          onPress={() => setCalendarTarget('DOB')}
                          activeOpacity={0.8}
                          style={[
                            styles.input,
                            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                            fieldErrors.dob && styles.inputError
                          ]}
                        >
                          <Text style={{ fontSize: 13.5, color: pDob ? '#0f172a' : '#94a3b8', fontWeight: pDob ? '700' : '400' }}>
                            {pDob || 'Select Date of Birth'}
                          </Text>
                          <FontAwesome name="calendar" size={15} color="#0f2452" />
                        </TouchableOpacity>
                        {fieldErrors.dob ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.dob}</Text> : null}
                      </View>
                      <View style={{ flex: 0.5 }}>
                        <Text style={styles.label}>Age (Auto)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#f1f5f9', color: '#0f2452', fontWeight: '700' }]}
                          value={pAge}
                          editable={false}
                          placeholder="Auto"
                          placeholderTextColor="#94a3b8"
                        />
                      </View>
                      <View ref={setFieldRef('placeOfBirth')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Place of Birth *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.placeOfBirth && styles.inputError]}
                          value={pPlaceOfBirth}
                          onKeyPress={(e) => preventInvalidTalukKey(e, pPlaceOfBirth)}
                          onChangeText={(val) => {
                            const { value, error } = processTalukInput(val, 'Place of birth');
                            setPPlaceOfBirth(value);
                            setFieldErrors((prev) => ({ ...prev, placeOfBirth: error }));
                          }}
                          placeholder="E.G. VIRUDHUNAGAR"
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.placeOfBirth ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.placeOfBirth}</Text> : null}
                      </View>
                    </FormRow>


                  {/* 2. PHOTO VALIDATION */}
                  <View style={styles.sectionHeaderBox}>
                    <Text style={styles.sectionHeaderText}>📸 2. PHOTO VALIDATION &amp; AADHAAR</Text>
                  </View>
                  <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#cbd5e1', gap: 12, marginBottom: 10 }}>
                    {/* Passport Photo (Single Upload / Camera & Cropper Button with Validation) */}
                    {Platform.OS === 'web' && (
                      <View ref={setFieldRef('photo')} style={{ gap: 6 }}>
                        <Text style={styles.label}>
                          Affix Passport Size Photo (JPG/PNG • 600×770 recommended • Max 5MB)
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#b45309', fontWeight: '600', lineHeight: 16 }}>
                          ⚠️ Please upload a clear solo human passport photo only. Group photos, animals, objects, or blurry/unrelated images will be rejected.
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <TouchableOpacity
                            onPress={() => setShowPhotoCropper(true)}
                            style={{ backgroundColor: '#0f2452', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 7 }}
                          >
                            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>📸 Upload / Camera Passport Photo</Text>
                          </TouchableOpacity>
                          {pPhoto ? (
                            <Image source={{ uri: pPhoto }} style={{ width: 52, height: 66, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1' }} />
                          ) : null}
                        </View>
                        {Number(pAge) > 0 && Number(pAge) < 18 && (
                          <View ref={setFieldRef('guardianConsent')}>
                            <TouchableOpacity
                              onPress={() => setPGuardianConsent(!pGuardianConsent)}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                            >
                              <Text style={{ fontSize: 13 }}>{pGuardianConsent ? '☑' : '☐'}</Text>
                              <Text style={{ fontSize: 11, color: '#334155', flex: 1 }}>
                                Parent / Guardian Consent: I confirm parent/guardian approval for this minor player&apos;s photo verification.
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {fieldErrors.photo ? (
                          <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.photo}</Text>
                        ) : pPhotoCheckMsg ? (
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#166534' }}>{pPhotoCheckMsg}</Text>
                        ) : null}
                      </View>
                    )}

                    <PassportPhotoCropperModal
                      visible={showPhotoCropper}
                      onClose={() => setShowPhotoCropper(false)}
                      onConfirm={(res) => {
                        if (!res.valid || !res.dataUri) return;
                        setPPhoto(res.dataUri);
                        setPPhotoClientAnalysis(res.clientFaceAnalysis || null);
                        setFieldErrors((prev) => ({ ...prev, photo: undefined }));
                        setPPhotoCheckMsg(
                          res.clientFaceAnalysis?.supported && res.clientFaceAnalysis.faceCount === 1
                            ? `✓ Cropped portrait (${res.width}×${res.height}px) • 1 human face detected`
                            : `✓ Cropped portrait (${res.width}×${res.height}px) • Queued for Admin face review`
                        );
                      }}
                    />

                    <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('aadhaar')} style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <FontAwesome name="id-card" size={13} color="#b91c1c" />
                          <Text style={styles.label}>Aadhaar Number (12 Digits) *</Text>
                        </View>
                        <Text style={{ fontSize: 10, color: pAadhaar.replace(/\D/g, '').length === 12 ? '#16a34a' : '#64748b', fontWeight: '700' }}>
                          {pAadhaar.replace(/\D/g, '').length === 12 ? '✓ 12/12 Digits' : `(${pAadhaar.replace(/\D/g, '').length}/12)`}
                        </Text>
                      </View>
                      <View style={[styles.dynamicInputWrap, fieldErrors.aadhaar ? styles.inputError : (pAadhaar.replace(/\D/g, '').length === 12 ? styles.dynamicInputSuccess : null)]}>
                        <View style={styles.aadhaarIconBox}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#b91c1c' }}>UIDAI</Text>
                        </View>
                        <TextInput
                          style={styles.dynamicInputCore}
                          value={pAadhaar}
                          onChangeText={(val) => {
                            const formatted = formatAadhaar(val);
                            setPAadhaar(formatted);
                            const rawDigits = formatted.replace(/\D/g, '');
                            if (rawDigits.length === 12) {
                              const res = validateAadhaar(rawDigits);
                              setFieldErrors((prev) => ({ ...prev, aadhaar: res.isValid ? undefined : res.error }));
                            } else if (rawDigits.length > 0 && (rawDigits[0] === '0' || rawDigits[0] === '1')) {
                              setFieldErrors((prev) => ({ ...prev, aadhaar: 'Aadhaar number cannot start with 0 or 1.' }));
                            } else {
                              setFieldErrors((prev) => ({ ...prev, aadhaar: undefined }));
                            }
                          }}
                          onBlur={() => {
                            if (pAadhaar.trim()) {
                              const res = validateAadhaar(pAadhaar);
                              setFieldErrors((prev) => ({ ...prev, aadhaar: res.isValid ? undefined : res.error }));
                            }
                          }}
                          placeholder="5432 9876 1234"
                          keyboardType="number-pad"
                          placeholderTextColor="#94a3b8"
                          maxLength={14}
                        />
                        {pAadhaar.replace(/\D/g, '').length === 12 && (
                          <View style={[styles.validCheckBadge, { backgroundColor: '#16a34a' }]}>
                            <Text style={styles.validCheckText}>✓</Text>
                          </View>
                        )}
                      </View>
                      {fieldErrors.aadhaar ? (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.aadhaar}</Text>
                      ) : (
                        <Text style={styles.helperText}>Indian 12-digit National Identification Number</Text>
                      )}

                      {/* Upload Aadhaar Card Image */}
                      <View style={{ marginTop: 10, gap: 6 }}>
                        <Text style={styles.label}>Upload Aadhaar Card (JPG/PNG)</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          {Platform.OS === 'web' ? (
                            <label
                              style={{
                                backgroundColor: '#1e3a8a',
                                color: '#ffffff',
                                padding: '8px 14px',
                                borderRadius: 7,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-block'
                              }}
                            >
                              🪪 {pAadhaarCardImage ? 'Change Aadhaar Card' : 'Upload Aadhaar Card'}
                              <input
                                type="file"
                                accept="image/*"
                                style={{ display: 'none' }}
                                onChange={(e: any) => {
                                  const file = e.target?.files?.[0];
                                  if (!file) return;
                                  const reader = new FileReader();
                                  reader.onload = () => {
                                    if (typeof reader.result === 'string') {
                                      setPAadhaarCardImage(reader.result);
                                    }
                                  };
                                  reader.readAsDataURL(file);
                                }}
                              />
                            </label>
                          ) : (
                            <TouchableOpacity
                              onPress={async () => {
                                const res = await ImagePicker.launchImageLibraryAsync({
                                  mediaTypes: ImagePicker.MediaTypeOptions.Images,
                                  quality: 0.7,
                                  base64: true
                                });
                                if (!res.canceled && res.assets?.[0]) {
                                  const asset = res.assets[0];
                                  setPAadhaarCardImage(
                                    asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri
                                  );
                                }
                              }}
                              style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 7 }}
                            >
                              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                                🪪 {pAadhaarCardImage ? 'Change Aadhaar Card' : 'Upload Aadhaar Card'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          {Boolean(pAadhaarCardImage) && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Image
                                source={{ uri: pAadhaarCardImage }}
                                style={{ width: 64, height: 42, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1' }}
                              />
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#166534' }}>✓ Uploaded</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>

                    </FormRow>
                  </View>

                  {/* 3. CRICKET PROFILE */}
                  <View style={styles.sectionHeaderBox}>
                    <Text style={styles.sectionHeaderText}>🏏 3. CRICKET PROFILE</Text>
                  </View>

                  {/* Row 3: Playing Role (left) & Taluk Jurisdiction (right) Dropdowns */}
                  <FormRow isMobile={isMobile}>
                    <DropdownField
                      label="Playing Role"
                      value={pRole}
                      options={dynamicPlayerRoles}
                      onSelect={handleRoleChange}
                    />
                    <DropdownField
                      label="Taluk Jurisdiction"
                      value={pTaluk}
                      options={dynamicTaluks}
                      onSelect={(val) => {
                        setPTaluk(val);
                        if (val !== 'Other') setPCustomTaluk('');
                        setFieldErrors((prev) => ({ ...prev, taluk: undefined }));
                      }}
                    />
                  </FormRow>

                  {/* Custom Taluk Input if "Other" is chosen */}
                  {pTaluk === 'Other' && (
                    <FormRow isMobile={isMobile}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Specify Taluk Name *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.taluk && styles.inputError]}
                          value={pCustomTaluk}
                          onKeyPress={(e) => preventInvalidTalukKey(e, pCustomTaluk)}
                          onChangeText={(val) => {
                            const { value, error } = processTalukInput(val);
                            setPCustomTaluk(value);
                            setFieldErrors((prev) => ({ ...prev, taluk: error }));
                          }}
                          placeholder="TYPE YOUR TALUK NAME HERE..."
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.taluk && (
                          <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.taluk}</Text>
                        )}
                      </View>
                    </FormRow>
                  )}

                  {/* Common Cricketing Attributes: Batting Style & Age Category */}
                  <FormRow isMobile={isMobile}>
                    <DropdownField
                      label="Batting Style"
                      value={pBattingStyle}
                      options={dynamicBattingStyles}
                      onSelect={setPBattingStyle}
                    />
                    <DropdownField
                      label="Age Category"
                      value={pCategory}
                      options={dynamicAgeCategories}
                      onSelect={setPCategory}
                    />
                  </FormRow>

                  {/* Dynamic Role Specialization Columns */}
                  {/* Case 1: Bowler Additional Fields */}
                  {isBowler && (
                    <>
                      <FormRow isMobile={isMobile}>
                        <DropdownField
                          label="Bowling Arm"
                          value={pBowlingArm}
                          options={BOWLING_ARMS}
                          onSelect={handleBowlingArmChange}
                        />
                        <DropdownField
                          label="Bowling Type"
                          value={pBowlingCategory}
                          options={BOWLING_CATEGORIES}
                          onSelect={handleBowlingCategoryChange}
                        />
                      </FormRow>
                      <FormRow isMobile={isMobile}>
                        <DropdownField
                          label="Bowling Action / Sub-Type"
                          value={pBowlingAction}
                          options={getBowlingActionOptions(pBowlingArm, pBowlingCategory)}
                          onSelect={setPBowlingAction}
                        />
                      </FormRow>
                    </>
                  )}

                  {/* Case 2: All-Rounder Additional Fields */}
                  {isAllRounder && (
                    <>
                      <FormRow isMobile={isMobile}>
                        <DropdownField
                          label="Bowling Arm"
                          value={pBowlingArm}
                          options={BOWLING_ARMS}
                          onSelect={handleBowlingArmChange}
                        />
                        <DropdownField
                          label="Bowling Type"
                          value={pBowlingCategory}
                          options={BOWLING_CATEGORIES}
                          onSelect={handleBowlingCategoryChange}
                        />
                      </FormRow>
                      <FormRow isMobile={isMobile}>
                        <DropdownField
                          label="Bowling Action / Sub-Type"
                          value={pBowlingAction}
                          options={getBowlingActionOptions(pBowlingArm, pBowlingCategory)}
                          onSelect={setPBowlingAction}
                        />
                      </FormRow>
                    </>
                  )}

                  {/* Case 3: Wicket Keeper Additional Fields */}
                  {isWicketKeeper && (
                    <FormRow isMobile={isMobile}>
                      <DropdownField
                        label="Keeper Specialization"
                        value={pKeeperSpec}
                        options={WICKET_KEEPER_SPECIALIZATIONS}
                        onSelect={setPKeeperSpec}
                      />
                    </FormRow>
                  )}

                    {/* Official Proficiency Checkboxes */}
                    <View style={{ gap: 8 }}>
                      <Text style={styles.label}>Proficiency (Tick Applicable)</Text>
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>Batter:</Text>
                        {(['RH', 'LH'] as const).map((h) => (
                          <TouchableOpacity
                            key={`bh-${h}`}
                            onPress={() => setPBatterHand(h)}
                            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: pBatterHand === h ? '#0f2452' : '#cbd5e1', backgroundColor: pBatterHand === h ? '#0f2452' : '#fff' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: pBatterHand === h ? '#facc15' : '#334155' }}>{h}</Text>
                          </TouchableOpacity>
                        ))}
                        {([
                          { k: 'OPEN', l: 'OPEN' },
                          { k: 'TOP_ORDER', l: 'TOP ORDER' },
                          { k: 'MIDDLE_ORDER', l: 'MIDDLE ORDER' }
                        ] as const).map((pos) => (
                          <TouchableOpacity
                            key={pos.k}
                            onPress={() => setPBatterPosition(pos.k)}
                            style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: pBatterPosition === pos.k ? '#0f2452' : '#cbd5e1', backgroundColor: pBatterPosition === pos.k ? '#0f2452' : '#fff' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: pBatterPosition === pos.k ? '#facc15' : '#334155' }}>{pos.l}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>Bowler:</Text>
                        {(['RH', 'LH'] as const).map((h) => (
                          <TouchableOpacity
                            key={`bwh-${h}`}
                            onPress={() => setPBowlerHand(pBowlerHand === h ? '' : h)}
                            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: pBowlerHand === h ? '#0f2452' : '#cbd5e1', backgroundColor: pBowlerHand === h ? '#0f2452' : '#fff' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: pBowlerHand === h ? '#facc15' : '#334155' }}>{h}</Text>
                          </TouchableOpacity>
                        ))}
                        {([
                          { k: 'MEDIUM', l: 'MEDIUM' },
                          { k: 'OFF_SPIN', l: 'OFF SPIN' },
                          { k: 'LEG_SPINNER', l: 'LEG SPINNER' },
                          { k: 'ORTHODOX', l: 'ORTHODOX' },
                          { k: 'CHINAMAN', l: 'CHINAMAN' }
                        ] as const).map((bt) => (
                          <TouchableOpacity
                            key={bt.k}
                            onPress={() => setPBowlerType(pBowlerType === bt.k ? '' : bt.k)}
                            style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: pBowlerType === bt.k ? '#0f2452' : '#cbd5e1', backgroundColor: pBowlerType === bt.k ? '#0f2452' : '#fff' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: pBowlerType === bt.k ? '#facc15' : '#334155' }}>{bt.l}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>Wicket Keeper:</Text>
                        {[true, false].map((wk) => (
                          <TouchableOpacity
                            key={String(wk)}
                            onPress={() => setPIsWicketKeeper(wk)}
                            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: pIsWicketKeeper === wk ? '#0f2452' : '#cbd5e1', backgroundColor: pIsWicketKeeper === wk ? '#0f2452' : '#fff' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: pIsWicketKeeper === wk ? '#facc15' : '#334155' }}>
                              {wk ? 'YES' : 'NO'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                  {/* Dynamic Cricketing Profile Summary Pill */}



                  {/* 4. EDUCATION & ADDRESS */}
                  <View style={styles.sectionHeaderBox}>
                    <Text style={styles.sectionHeaderText}>🏫 4. EDUCATION &amp; ADDRESS</Text>
                  </View>
                  <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#cbd5e1', gap: 12, marginBottom: 10 }}>
                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('club')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Select Team *</Text>
                        <TouchableOpacity
                          style={[
                            styles.input,
                            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                            fieldErrors.club && styles.inputError
                          ]}
                          onPress={() => setTeamDropdownOpen(true)}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontSize: 13.5, color: pClub ? '#0f172a' : '#94a3b8', fontWeight: pClub ? '700' : '400', flex: 1 }} numberOfLines={1}>
                            {pClub || 'Select Registered & Approved Team'}
                          </Text>
                          <Text style={{ fontSize: 12, color: '#64748b' }}>▼</Text>
                        </TouchableOpacity>
                        {fieldErrors.club ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.club}</Text> : null}

                        <Modal
                          visible={teamDropdownOpen}
                          transparent
                          animationType="fade"
                          onRequestClose={() => setTeamDropdownOpen(false)}
                        >
                          <TouchableOpacity
                            style={{
                              flex: 1,
                              backgroundColor: 'rgba(15, 23, 42, 0.55)',
                              justifyContent: 'center',
                              alignItems: 'center',
                              padding: 20
                            }}
                            activeOpacity={1}
                            onPress={() => setTeamDropdownOpen(false)}
                          >
                            <TouchableOpacity
                              activeOpacity={1}
                              onPress={() => {}}
                              style={{
                                width: '100%',
                                maxWidth: 440,
                                maxHeight: '75%',
                                backgroundColor: '#ffffff',
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                overflow: 'hidden'
                              }}
                            >
                              <View style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingHorizontal: 16,
                                paddingVertical: 12,
                                backgroundColor: '#0f2452'
                              }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#ffffff' }}>
                                  Select Approved Team
                                </Text>
                                <TouchableOpacity onPress={() => setTeamDropdownOpen(false)}>
                                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#facc15' }}>✕</Text>
                                </TouchableOpacity>
                              </View>
                              <ScrollView style={{ maxHeight: 360 }}>
                                {approvedTeamsList.length === 0 ? (
                                  <View style={{ padding: 20, alignItems: 'center' }}>
                                    <Text style={{ fontSize: 13, color: '#64748b' }}>
                                      No approved teams found yet.
                                    </Text>
                                  </View>
                                ) : (
                                  approvedTeamsList.map((tm) => {
                                    const isSel = pTeamId === tm.id || pClub === tm.name;
                                    return (
                                      <TouchableOpacity
                                        key={tm.id}
                                        style={{
                                          paddingHorizontal: 16,
                                          paddingVertical: 12,
                                          backgroundColor: isSel ? '#eff6ff' : '#ffffff',
                                          borderBottomWidth: 1,
                                          borderBottomColor: '#f1f5f9',
                                          flexDirection: 'row',
                                          alignItems: 'center',
                                          justifyContent: 'space-between'
                                        }}
                                        onPress={() => {
                                          setPTeamId(tm.id);
                                          setPClub(tm.name);
                                          setTeamDropdownOpen(false);
                                          setFieldErrors((prev) => ({ ...prev, club: undefined }));
                                        }}
                                      >
                                        <View style={{ flex: 1 }}>
                                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#0f172a' }}>{tm.name}</Text>
                                          {Boolean(tm.taluk) && (
                                            <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>{tm.taluk}</Text>
                                          )}
                                        </View>
                                        {isSel && <Text style={{ fontSize: 14, fontWeight: '900', color: '#1d4ed8' }}>✓</Text>}
                                      </TouchableOpacity>
                                    );
                                  })
                                )}
                              </ScrollView>
                            </TouchableOpacity>
                          </TouchableOpacity>
                        </Modal>
                      </View>
                      <View ref={setFieldRef('fatherName')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Father&apos;s Name *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.fatherName && styles.inputError]}
                          value={pFatherName}
                          onChangeText={(val) => {
                            const { value, error } = processNameInput(val, 'Father Name');
                            setPFatherName(value);
                            setFieldErrors((prev) => ({ ...prev, fatherName: error }));
                          }}
                          onBlur={() => {
                            const normalized = normalizeSpaces(pFatherName).toUpperCase();
                            if (normalized !== pFatherName) setPFatherName(normalized);
                            const res = validateName(normalized, 'Father Name');
                            setFieldErrors((prev) => ({ ...prev, fatherName: res.isValid ? undefined : res.error }));
                          }}
                          onKeyPress={(e) => preventInvalidNameKey(e, pFatherName)}
                          placeholder="e.g. R. MAHALINGAM"
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.fatherName ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.fatherName}</Text> : null}
                      </View>
                    </FormRow>

                    {/* Studying / Working Section */}
                    <View style={{ gap: 8 }}>
                      <Text style={styles.label}>Current Status (Studying / Working)</Text>
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        {([
                          { key: 'STUDYING', label: '🎓 Studying (School / College)' },
                          { key: 'WORKING', label: '💼 Working (Govt / Bank / Institution)' },
                          { key: 'NONE', label: 'Other' }
                        ] as const).map((opt) => (
                          <TouchableOpacity
                            key={opt.key}
                            onPress={() => {
                              setPOccupationType(opt.key);
                              if (opt.key === 'STUDYING') {
                                setPWorkingInstitution('');
                                setFieldErrors((prev) => ({ ...prev, workingInstitution: undefined }));
                              } else if (opt.key === 'WORKING') {
                                setPStudyingInstitution('');
                                setPBranchYearSec('');
                                setPClassSection('');
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  studyingInstitution: undefined,
                                  studyLevel: undefined,
                                  branchYearSec: undefined,
                                  classSection: undefined,
                                }));
                              } else {
                                setPWorkingInstitution('');
                                setPStudyingInstitution('');
                                setPBranchYearSec('');
                                setPClassSection('');
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  workingInstitution: undefined,
                                  studyingInstitution: undefined,
                                  studyLevel: undefined,
                                  branchYearSec: undefined,
                                  classSection: undefined,
                                }));
                              }
                            }}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 7,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: pOccupationType === opt.key ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pOccupationType === opt.key ? '#0f2452' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: pOccupationType === opt.key ? '#facc15' : '#334155' }}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {pOccupationType === 'STUDYING' && (
                        <View style={{ gap: 8 }}>
                          <View ref={setFieldRef('studyingInstitution')}>
                            <TextInput
                              style={[styles.input, fieldErrors.studyingInstitution && styles.inputError]}
                              value={pStudyingInstitution}
                              onChangeText={(val) => {
                                const sanitized = sanitizeSpaceCollapsedInput(val);
                                setPStudyingInstitution(sanitized);
                                const res = validateStudyingInstitution(sanitized);
                                setFieldErrors((prev) => ({ ...prev, studyingInstitution: res.isValid ? undefined : res.error }));
                              }}
                              onBlur={() => {
                                const normalized = normalizeSpaces(pStudyingInstitution);
                                if (normalized !== pStudyingInstitution) setPStudyingInstitution(normalized);
                                const res = validateStudyingInstitution(normalized);
                                setFieldErrors((prev) => ({ ...prev, studyingInstitution: res.isValid ? undefined : res.error }));
                              }}
                              onKeyPress={(e) => preventLeadingSpaceKey(e, pStudyingInstitution)}
                              placeholder="NAME OF SCHOOL OR COLLEGE *"
                              placeholderTextColor="#94a3b8"
                              autoCapitalize="words"
                            />
                            {fieldErrors.studyingInstitution ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.studyingInstitution}</Text> : null}
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            {(['COLLEGE', 'SCHOOL'] as const).map((lvl) => (
                              <TouchableOpacity
                                key={lvl}
                                onPress={() => {
                                  setPStudyLevel(lvl);
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    studyLevel: undefined,
                                    branchYearSec: lvl === 'SCHOOL' ? undefined : prev.branchYearSec,
                                    classSection: lvl === 'COLLEGE' ? undefined : prev.classSection,
                                  }));
                                }}
                                style={{
                                  paddingHorizontal: 12,
                                  paddingVertical: 6,
                                  borderRadius: 6,
                                  borderWidth: 1,
                                  borderColor: pStudyLevel === lvl ? '#0284c7' : '#cbd5e1',
                                  backgroundColor: pStudyLevel === lvl ? '#e0f2fe' : '#ffffff'
                                }}
                              >
                                <Text style={{ fontSize: 11.5, fontWeight: '700', color: pStudyLevel === lvl ? '#0369a1' : '#475569' }}>
                                  {lvl}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                          {fieldErrors.studyLevel ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.studyLevel}</Text> : null}
                          {pStudyLevel === 'COLLEGE' ? (
                            <View ref={setFieldRef('branchYearSec')}>
                              <TextInput
                                style={[styles.input, fieldErrors.branchYearSec && styles.inputError]}
                                value={pBranchYearSec}
                                onChangeText={(val) => {
                                  const sanitized = sanitizeSpaceCollapsedInput(val);
                                  setPBranchYearSec(sanitized);
                                  const res = validateStudyBranchOrClass(sanitized, 'COLLEGE');
                                  setFieldErrors((prev) => ({ ...prev, branchYearSec: res.isValid ? undefined : res.error }));
                                }}
                                onBlur={() => {
                                  const normalized = normalizeSpaces(pBranchYearSec);
                                  if (normalized !== pBranchYearSec) setPBranchYearSec(normalized);
                                  const res = validateStudyBranchOrClass(normalized, 'COLLEGE');
                                  setFieldErrors((prev) => ({ ...prev, branchYearSec: res.isValid ? undefined : res.error }));
                                }}
                                onKeyPress={(e) => preventLeadingSpaceKey(e, pBranchYearSec)}
                                placeholder="e.g. B.Sc Computer Science - III Year - A"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="words"
                              />
                              {fieldErrors.branchYearSec ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.branchYearSec}</Text> : null}
                            </View>
                          ) : (
                            <View ref={setFieldRef('classSection')}>
                              <TextInput
                                style={[styles.input, fieldErrors.classSection && styles.inputError]}
                                value={pClassSection}
                                onChangeText={(val) => {
                                  const sanitized = sanitizeSpaceCollapsedInput(val);
                                  setPClassSection(sanitized);
                                  const res = validateStudyBranchOrClass(sanitized, 'SCHOOL');
                                  setFieldErrors((prev) => ({ ...prev, classSection: res.isValid ? undefined : res.error }));
                                }}
                                onBlur={() => {
                                  const normalized = normalizeSpaces(pClassSection);
                                  if (normalized !== pClassSection) setPClassSection(normalized);
                                  const res = validateStudyBranchOrClass(normalized, 'SCHOOL');
                                  setFieldErrors((prev) => ({ ...prev, classSection: res.isValid ? undefined : res.error }));
                                }}
                                onKeyPress={(e) => preventLeadingSpaceKey(e, pClassSection)}
                                placeholder="e.g. 10th Standard - A Section"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="words"
                              />
                              {fieldErrors.classSection ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.classSection}</Text> : null}
                            </View>
                          )}
                          {renderDocumentUploadField(
                            'Upload Bonafide Certificate (JPG/PNG)',
                            'Bonafide Certificate',
                            pBonafideImage,
                            setPBonafideImage
                          )}
                        </View>
                      )}

                      {pOccupationType === 'WORKING' && (
                        <View ref={setFieldRef('workingInstitution')} style={{ gap: 6 }}>
                          <TextInput
                            style={[styles.input, fieldErrors.workingInstitution && styles.inputError]}
                            value={pWorkingInstitution}
                            onChangeText={(val) => {
                              const sanitized = sanitizeSpaceCollapsedInput(val);
                              setPWorkingInstitution(sanitized);
                              const res = validateWorkingInstitution(sanitized);
                              setFieldErrors((prev) => ({ ...prev, workingInstitution: res.isValid ? undefined : res.error }));
                            }}
                            onBlur={() => {
                              const normalized = normalizeSpaces(pWorkingInstitution);
                              if (normalized !== pWorkingInstitution) setPWorkingInstitution(normalized);
                              const res = validateWorkingInstitution(normalized);
                              setFieldErrors((prev) => ({ ...prev, workingInstitution: res.isValid ? undefined : res.error }));
                            }}
                            onKeyPress={(e) => preventLeadingSpaceKey(e, pWorkingInstitution)}
                            placeholder="NAME OF INSTITUTION OR BANK OR GOVT OFFICE *"
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="words"
                          />
                          {fieldErrors.workingInstitution ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.workingInstitution}</Text> : null}
                          {renderDocumentUploadField(
                            'Upload Offer Letter (JPG/PNG)',
                            'Offer Letter',
                            pOfferLetterImage,
                            setPOfferLetterImage
                          )}
                        </View>
                      )}
                    </View>

                    <View ref={setFieldRef('address')}>
                      <Text style={styles.label}>Address for Communication (Aadhaar / Passport Proof) *</Text>
                      <TextInput
                        style={[styles.input, { minHeight: 58, textAlignVertical: 'top' }, fieldErrors.address && styles.inputError]}
                        value={pAddress}
                        onChangeText={(val) => {
                          const sanitized = sanitizeAddressInput(val);
                          setPAddress(sanitized);
                          const res = validateAddress(sanitized);
                          setFieldErrors((prev) => ({ ...prev, address: res.isValid ? undefined : res.error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeAddress(pAddress);
                          if (normalized !== pAddress) setPAddress(normalized);
                          const res = validateAddress(normalized);
                          setFieldErrors((prev) => ({ ...prev, address: res.isValid ? undefined : res.error }));
                        }}
                        onKeyPress={(e) => preventLeadingSpaceKey(e, pAddress)}
                        placeholder="Door No, Street, Area, District, PIN Code"
                        multiline
                        placeholderTextColor="#94a3b8"
                      />
                      {fieldErrors.address ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.address}</Text> : null}
                    </View>

                  </View>

                  {/* 5. DECLARATION */}
                  <View style={styles.sectionHeaderBox}>
                    <Text style={styles.sectionHeaderText}>📝 5. DECLARATION</Text>
                  </View>
                  <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#cbd5e1', gap: 10, marginBottom: 10 }}>
                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('declarationPlace')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Declaration Place *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.declarationPlace && styles.inputError]}
                          value={pDeclarationPlace}
                          onChangeText={(val) => {
                            const sanitized = sanitizeSpaceCollapsedInput(val);
                            setPDeclarationPlace(sanitized);
                            const res = validateDeclarationPlace(sanitized);
                            setFieldErrors((prev) => ({ ...prev, declarationPlace: res.isValid ? undefined : res.error }));
                          }}
                          onBlur={() => {
                            const normalized = normalizeSpaces(pDeclarationPlace);
                            if (normalized !== pDeclarationPlace) setPDeclarationPlace(normalized);
                            const res = validateDeclarationPlace(normalized);
                            setFieldErrors((prev) => ({ ...prev, declarationPlace: res.isValid ? undefined : res.error }));
                          }}
                          onKeyPress={(e) => preventLeadingSpaceKey(e, pDeclarationPlace)}
                          placeholder="Virudhunagar"
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="words"
                        />
                        {fieldErrors.declarationPlace ? <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.declarationPlace}</Text> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Declaration Date (Auto)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#f1f5f9', color: '#0f2452', fontWeight: '700' }]}
                          value={yyyyMmDdToDdMmYyyy(getTodayYyyyMmDd())}
                          editable={false}
                          selectTextOnFocus={false}
                          accessibilityLabel="Declaration Date (Automatic Read-only)"
                        />
                        <Text style={styles.helperText}>Automatically set to today&apos;s date (DD/MM/YYYY)</Text>
                      </View>
                    </FormRow>

                  <View ref={setFieldRef('agree')}>
                  <TouchableOpacity
                    style={styles.checkboxRow}
                    onPress={() => {
                      const next = !pAgreed;
                      setPAgreed(next);
                      setFieldErrors((prev) => ({ ...prev, agree: next ? undefined : 'Please accept the declaration to proceed.' }));
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, pAgreed && styles.checkboxChecked]}>
                      {pAgreed && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I hereby declare that all information furnished is true and accurate according to association guidelines.
                    </Text>
                  </TouchableOpacity>
                  {fieldErrors.agree && (
                    <Text style={[styles.fieldErrorText, { marginTop: -4, marginBottom: 6 }]}>⚠️ {fieldErrors.agree}</Text>
                  )}
                  </View>

                  </View>

                  {/* 6. EMAIL VERIFICATION & PASSWORD SETUP */}
                  {renderVerificationAndPasswordBlock()}


                  {/* 7. FINAL SUBMIT */}
                  <TouchableOpacity
                    style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
                    onPress={handlePlayerSubmit}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#000000" size="small" />
                    ) : (
                      <Text style={styles.submitBtnText}>
                        {isEmailVerified ? 'Submit Player Registration' : 'Verify Email & Submit Registration'}
                      </Text>
                    )}
                  </TouchableOpacity>


                  <CalendarPickerModal
                    visible={calendarTarget !== null}
                    title={calendarTarget === 'DOB' ? 'Select Date of Birth (Min Age 5+)' : 'Select Declaration Date'}
                    value={calendarTarget === 'DOB' ? pDob : yyyyMmDdToDdMmYyyy(pDeclarationDate)}
                    showToday={calendarTarget !== 'DOB'}
                    maxDate={
                      calendarTarget === 'DOB'
                        ? new Date(new Date().getFullYear() - 5, new Date().getMonth(), new Date().getDate())
                        : new Date()
                    }
                    onClose={() => setCalendarTarget(null)}
                    onSelect={(ddmmyyyy) => {
                      if (calendarTarget === 'DOB') {
                        setPDob(ddmmyyyy);
                        const m = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
                        if (m) {
                          const birth = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
                          const now = new Date();
                          let age = now.getFullYear() - birth.getFullYear();
                          const mDiff = now.getMonth() - birth.getMonth();
                          if (mDiff < 0 || (mDiff === 0 && now.getDate() < birth.getDate())) age--;
                          setPAge(age >= 0 ? String(age) : '');
                        }
                        setFieldErrors((prev) => ({ ...prev, dob: undefined }));
                      } else if (calendarTarget === 'DECLARATION') {
                        const isoDate = ddmmyyyyToYyyyMmDd(ddmmyyyy);
                        setPDeclarationDate(isoDate);
                        const res = validateDeclarationDate(isoDate);
                        setFieldErrors((prev) => ({ ...prev, declarationDate: res.isValid ? undefined : res.error }));
                      }
                    }}
                  />

                </>
              )}
              {/* PLAYER REGISTRATION - COMMENTED OUT */}

              {/* ========================================================= */}
              {/* 2. TEAM & COACH FORM */}
              {/* ========================================================= */}
              {activeRole === 'TEAM' && (
                <>
                  <View style={styles.sectionHeaderBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.sectionHeaderText}>🛡️ TEAM CLUB</Text>
                      <TouchableOpacity onPress={handleDemoFill}>
                        <Text style={styles.demoFillLink}>{isDemoFilled ? '✕ Clear Demo' : '⚡ Demo Fill'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Row 1: Team Name (left) & Coach Name (right) */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('teamName')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Official Club / Team Name *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.teamName && styles.inputError]}
                        value={teamName}
                        onChangeText={(val) => {
                          const { value, error } = processTeamNameInput(val, 'Team Name');
                          setTeamName(value);
                          setFieldErrors((prev) => ({ ...prev, teamName: error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeSpaces(teamName).toUpperCase();
                          if (normalized !== teamName) setTeamName(normalized);
                          const err = validateTeamNameValue(normalized, 'Team Name');
                          setFieldErrors((prev) => ({ ...prev, teamName: err || undefined }));
                        }}
                        onKeyPress={(e) => preventInvalidTeamNameKey(e, teamName)}
                        placeholder="e.g. SIVAKASI SUPER_STRIKERS"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                      />
                      {fieldErrors.teamName && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.teamName}</Text>
                      )}
                    </View>
                    <View ref={setFieldRef('name')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Official Name (Optional)</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.name && styles.inputError]}
                        value={coachName}
                        onChangeText={(val) => {
                          if (!val.trim()) {
                            setCoachName(val);
                            setFieldErrors((prev) => ({ ...prev, name: undefined }));
                            return;
                          }
                          const { value, error } = processNameInput(val, 'Official Name');
                          setCoachName(value);
                          setFieldErrors((prev) => ({ ...prev, name: error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeSpaces(coachName).toUpperCase();
                          if (normalized !== coachName) setCoachName(normalized);
                          const err = normalized ? validateNameValue(normalized, 'Official Name') : null;
                          setFieldErrors((prev) => ({ ...prev, name: err || undefined }));
                        }}
                        onKeyPress={(e) => preventInvalidNameKey(e, coachName)}
                        placeholder="e.g. M. THIRUKUMARAN"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                      />
                      {fieldErrors.name && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.name}</Text>
                      )}
                      {/* Optional Captain & Wicket Keeper selection */}
                      {(activeRole as string) === 'PLAYER' && (
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          <TouchableOpacity
                            onPress={() => setPIsCaptain(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsCaptain ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsCaptain ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsCaptain ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsCaptain ? '#0f2452' : '#475569' }}>
                              Captain (Optional)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => setPIsWicketKeeper(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsWicketKeeper ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsWicketKeeper ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsWicketKeeper ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsWicketKeeper ? '#0f2452' : '#475569' }}>
                              Wicket Keeper (Optional)
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 2: Coach Email (left) & Coach Phone (right) */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('email')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Official Email Address (Optional)</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.email && styles.inputError]}
                        value={coachEmail}
                        onChangeText={(val) => {
                          const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                          setCoachEmail(sanitized);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailOnType(sanitized, 'Official Email Address');
                          setFieldErrors((prev) => ({ ...prev, email: err }));
                        }}
                        onBlur={() => {
                          if (coachEmail) {
                            const err = validateEmailValue(coachEmail, 'Official Email Address');
                            setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                          }
                        }}
                        placeholder="e.g. thirukumaran18102006@gmail.com"
                        onKeyPress={preventSpaceKey}
                        keyboardType="email-address"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                      />
                      <EmailDomainSuggestions
                        value={coachEmail}
                        onSelectDomain={(completed) => {
                          setCoachEmail(completed);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailValue(completed, 'Official Email Address');
                          setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                        }}
                      />
                      {fieldErrors.email && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.email}</Text>
                      )}
                    </View>

                    {/* Coach Phone Number Input */}
                    <View ref={setFieldRef('coachMobile')} style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <FontAwesome name="phone" size={13} color="#0284c7" />
                          <Text style={styles.label}>Official Phone Number (Optional)</Text>
                        </View>
                        <Text style={{ fontSize: 10, color: coachMobile.replace(/\D/g, '').length === 10 ? '#16a34a' : '#64748b', fontWeight: '700' }}>
                          {coachMobile.replace(/\D/g, '').length === 10 ? '✓ 10/10 Digits' : `(${coachMobile.replace(/\D/g, '').length}/10)`}
                        </Text>
                      </View>
                      <View style={[styles.dynamicInputWrap, fieldErrors.coachMobile ? styles.inputError : (coachMobile.replace(/\D/g, '').length === 10 ? styles.dynamicInputSuccess : null)]}>
                        <View style={styles.phonePrefixBox}>
                          <Text style={styles.phonePrefixText}>🇮🇳 +91</Text>
                        </View>
                        <TextInput
                          style={styles.dynamicInputCore}
                          value={coachMobile}
                          onChangeText={(val) => {
                            const cleaned = formatPhone(val);
                            setCoachMobile(cleaned);
                            if (cleaned.length === 10) {
                              const res = validatePhone(cleaned, 'Official Phone Number');
                              setFieldErrors((prev) => ({ ...prev, coachMobile: res.isValid ? undefined : res.error }));
                            } else {
                              setFieldErrors((prev) => ({ ...prev, coachMobile: undefined }));
                            }
                          }}
                          onBlur={() => {
                            if (coachMobile.trim()) {
                              const res = validatePhone(coachMobile, 'Official Phone Number');
                              setFieldErrors((prev) => ({ ...prev, coachMobile: res.isValid ? undefined : res.error }));
                            }
                          }}
                          placeholder="9876543210"
                          keyboardType="phone-pad"
                          autoComplete="tel"
                          placeholderTextColor="#94a3b8"
                          maxLength={10}
                          accessibilityLabel="Player 10-digit phone number"
                        />
                        {coachMobile.replace(/\D/g, '').length === 10 && (
                          <View style={styles.validCheckBadge}>
                            <Text style={styles.validCheckText}>✓</Text>
                          </View>
                        )}
                      </View>
                      {fieldErrors.coachMobile ? (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.coachMobile}</Text>
                      ) : (
                        <Text style={styles.helperText}>Used for official club & match notifications</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 3: Coach Aadhaar (left) & Team Taluk (right) */}
                  <FormRow isMobile={isMobile}>
                    {/* Coach Aadhaar Number Input */}
                    <View ref={setFieldRef('coachAadhaar')} style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <FontAwesome name="id-card" size={13} color="#b91c1c" />
                          <Text style={styles.label}>Official Aadhaar Number (Optional)</Text>
                        </View>
                        <Text style={{ fontSize: 10, color: coachAadhaar.replace(/\D/g, '').length === 12 ? '#16a34a' : '#64748b', fontWeight: '700' }}>
                          {coachAadhaar.replace(/\D/g, '').length === 12 ? '✓ 12/12 Digits' : `(${coachAadhaar.replace(/\D/g, '').length}/12)`}
                        </Text>
                      </View>
                      <View style={[styles.dynamicInputWrap, fieldErrors.coachAadhaar ? styles.inputError : (coachAadhaar.replace(/\D/g, '').length === 12 ? styles.dynamicInputSuccess : null)]}>
                        <View style={styles.aadhaarIconBox}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#b91c1c' }}>UIDAI</Text>
                        </View>
                        <TextInput
                          style={styles.dynamicInputCore}
                          value={coachAadhaar}
                          onChangeText={(val) => {
                            const formatted = formatAadhaar(val);
                            setCoachAadhaar(formatted);
                            const rawDigits = formatted.replace(/\D/g, '');
                            if (rawDigits.length === 12) {
                              const res = validateAadhaar(rawDigits);
                              setFieldErrors((prev) => ({ ...prev, coachAadhaar: res.isValid ? undefined : res.error }));
                            } else if (rawDigits.length > 0 && (rawDigits[0] === '0' || rawDigits[0] === '1')) {
                              setFieldErrors((prev) => ({ ...prev, coachAadhaar: 'Aadhaar number cannot start with 0 or 1.' }));
                            } else {
                              setFieldErrors((prev) => ({ ...prev, coachAadhaar: undefined }));
                            }
                          }}
                          onBlur={() => {
                            if (coachAadhaar.trim()) {
                              const res = validateAadhaar(coachAadhaar);
                              setFieldErrors((prev) => ({ ...prev, coachAadhaar: res.isValid ? undefined : res.error }));
                            }
                          }}
                          placeholder="5432 9876 1234"
                          keyboardType="number-pad"
                          placeholderTextColor="#94a3b8"
                          maxLength={14}
                        />
                        {coachAadhaar.replace(/\D/g, '').length === 12 && (
                          <View style={[styles.validCheckBadge, { backgroundColor: '#16a34a' }]}>
                            <Text style={styles.validCheckText}>✓</Text>
                          </View>
                        )}
                      </View>
                      {fieldErrors.coachAadhaar ? (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.coachAadhaar}</Text>
                      ) : (
                        <Text style={styles.helperText}>Indian 12-digit National Identification Number</Text>
                      )}
                    </View>

                    <DropdownField
                      label="Team Taluk Jurisdiction"
                      value={teamTaluk}
                      options={dynamicTaluks}
                      onSelect={(val) => {
                        setTeamTaluk(val);
                        if (val !== 'Other') setTeamCustomTaluk('');
                        setFieldErrors((prev) => ({ ...prev, taluk: undefined }));
                      }}
                    />
                  </FormRow>

                  {/* Custom Taluk Input if "Other" is chosen */}
                  {teamTaluk === 'Other' && (
                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('taluk')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Specify Team Taluk Name *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.taluk && styles.inputError]}
                          value={teamCustomTaluk}
                          onKeyPress={(e) => preventInvalidTalukKey(e, teamCustomTaluk)}
                          onChangeText={(val) => {
                            const { value, error } = processTalukInput(val);
                            setTeamCustomTaluk(value);
                            setFieldErrors((prev) => ({ ...prev, taluk: error }));
                          }}
                          placeholder="TYPE YOUR TEAM'S TALUK NAME HERE..."
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.taluk && (
                          <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.taluk}</Text>
                        )}
                      </View>
                    </FormRow>
                  )}

                  {false && (
                  <>
                  {/* 15 Squad Players Builder */}
                  <View ref={setFieldRef('squad')} style={styles.squadHeaderRow}>
                    <Text style={styles.squadSectionTitle}>
                      Squad Players ({players.length} added)
                    </Text>
                    <TouchableOpacity style={styles.autoFillBtn} onPress={handleAutoFillSampleSquad}>
                      <Text style={styles.autoFillBtnText}>{isSampleSquadFilled && players.length > 0 ? '✕ Clear Squad' : '⚡ Fill Sample Squad'}</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.addPlayerContainer}>
                    {editingPlayerId && (
                      <View style={{ backgroundColor: '#fef3c7', borderRadius: 5, padding: 6, marginBottom: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ color: '#92400e', fontSize: 11, fontWeight: '700' }}>✏️ Editing player — make changes and click Update</Text>
                        <TouchableOpacity onPress={handleCancelEdit}>
                          <Text style={{ color: '#dc2626', fontSize: 11, fontWeight: '800' }}>✕ Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    {/* Row 1 (Primary): Player Registered Email Address + Autocomplete */}
                    <View ref={squadLookupBoxRef} style={{ marginBottom: 10 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <Text style={styles.label}>Search Player (Name, Email, or Association ID) *</Text>
                        {selectedSquadProfile && squadLookupStatus === 'ready' && (
                          <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#166534' }}>
                              ✓ Retrieved from registered player account
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          style={[
                            styles.input,
                            { marginBottom: 0, paddingRight: squadPlayerEmail.length > 0 ? 38 : 12 },
                            fieldErrors.squadPlayerEmail && styles.inputError
                          ]}
                          value={squadPlayerEmail}
                          onChangeText={(val) => {
                            setSquadPlayerEmail(val);
                            const normalized = val.trim().toLowerCase();
                            if (selectedRegisteredEmail && normalized !== selectedRegisteredEmail) {
                              setSelectedRegisteredEmail(null);
                              setSelectedSquadProfile(null);
                              setSquadPlayerName('');
                              setSquadPlayerPhone('');
                              setSquadPlayerAadhaar('');
                              setSquadLookupStatus('idle');
                              setSquadLookupError(null);
                            }
                            if (normalized.includes('@')) {
                              const err = validateEmailOnType(normalized, 'Squad Player Email');
                              setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: err }));
                            } else {
                              setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: undefined }));
                            }
                          }}
                          onKeyPress={(e: any) => {
                            if (!squadDropdownOpen || squadSearchResults.length === 0) return;
                            const key = e?.nativeEvent?.key;
                            if (key === 'ArrowDown') {
                              e.preventDefault?.();
                              setHighlightedSquadIdx((prev) => (prev + 1) % squadSearchResults.length);
                            } else if (key === 'ArrowUp') {
                              e.preventDefault?.();
                              setHighlightedSquadIdx((prev) => (prev <= 0 ? squadSearchResults.length - 1 : prev - 1));
                            } else if (key === 'Enter' && highlightedSquadIdx >= 0 && squadSearchResults[highlightedSquadIdx]) {
                              e.preventDefault?.();
                              handleSelectRegisteredPlayer(squadSearchResults[highlightedSquadIdx].email);
                            } else if (key === 'Escape') {
                              setSquadDropdownOpen(false);
                              setHighlightedSquadIdx(-1);
                            }
                          }}
                          onBlur={() => {
                            const trimmed = squadPlayerEmail.trim();
                            if (trimmed && !squadDropdownOpen && !selectedSquadProfile && trimmed.includes('@')) {
                              const err = validateEmailValue(trimmed, 'Squad Player Email');
                              if (err) setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: err }));
                            }
                          }}
                          placeholder="Type at least 3 chars of Name, Email, or Association ID (e.g. 26CAVD001)"
                          keyboardType="default"
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="none"
                        />
                        {squadPlayerEmail.length > 0 && (
                          <TouchableOpacity
                            onPress={() => {
                              setSquadPlayerEmail('');
                              setSelectedRegisteredEmail(null);
                              setSelectedSquadProfile(null);
                              setSquadPlayerName('');
                              setSquadPlayerPhone('');
                              setSquadPlayerAadhaar('');
                              setSquadSearchResults([]);
                              setSquadSearchDone(false);
                              setSquadDropdownOpen(false);
                              setHighlightedSquadIdx(-1);
                              setSquadLookupStatus('idle');
                              setSquadLookupError(null);
                              setFieldErrors((prev) => ({ ...prev, squadPlayerEmail: undefined }));
                            }}
                            accessibilityRole="button"
                            accessibilityLabel="Clear player email"
                            style={{
                              position: 'absolute',
                              right: 8,
                              width: 26,
                              height: 26,
                              borderRadius: 13,
                              backgroundColor: '#e2e8f0',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#334155', lineHeight: 14 }}>✕</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {isSearchingSquadPlayer && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingHorizontal: 4 }}>
                          <ActivityIndicator size="small" color="#0f2452" />
                          <Text style={{ fontSize: 11.5, color: '#64748b', fontWeight: '600' }}>
                            Searching verified player accounts...
                          </Text>
                        </View>
                      )}

                      {!isSearchingSquadPlayer && squadDropdownOpen && squadSearchResults.length > 0 && (
                        <View
                          style={{
                            marginTop: 4,
                            backgroundColor: '#ffffff',
                            borderWidth: 1,
                            borderColor: '#cbd5e1',
                            borderRadius: 8,
                            overflow: 'hidden',
                          }}
                        >
                          {squadSearchResults.slice(0, 5).map((p, idx) => {
                            const isActive = idx === highlightedSquadIdx;
                            return (
                              <TouchableOpacity
                                key={p.id || p.email}
                                onPress={() => handleSelectRegisteredPlayer(p.email)}
                                activeOpacity={0.75}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 10,
                                  paddingHorizontal: 10,
                                  paddingVertical: 9,
                                  backgroundColor: isActive ? '#eff6ff' : '#ffffff',
                                  borderTopWidth: idx > 0 ? 1 : 0,
                                  borderTopColor: '#f1f5f9',
                                }}
                              >
                                <View
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 15,
                                    backgroundColor: '#eff6ff',
                                    borderWidth: 1,
                                    borderColor: '#bfdbfe',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    overflow: 'hidden',
                                  }}
                                >
                                  {p.photo ? (
                                    <Image
                                      source={{ uri: resolveImageUrl(p.photo) || p.photo }}
                                      style={{ width: 30, height: 30, borderRadius: 15 }}
                                      resizeMode="contain"
                                    />
                                  ) : (
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#1d4ed8' }}>
                                      {(p.name || p.email || 'P').charAt(0).toUpperCase()}
                                    </Text>
                                  )}
                                </View>
                                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                                      {p.name || 'Registered Player'}
                                    </Text>
                                    {p.associationPlayerId ? (
                                      <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#92400e' }}>{p.associationPlayerId}</Text>
                                      </View>
                                    ) : null}
                                  </View>
                                  <Text style={{ fontSize: 11.5, color: '#64748b', fontWeight: '600' }} numberOfLines={1}>
                                    {p.email}{p.existingTeam ? ` • Team: ${p.existingTeam}` : ''}
                                  </Text>
                                </View>
                                <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#166534' }}>✓ Verified</Text>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}

                      {/* Validation Cases B, C, D, E, F */}
                      {!isSearchingSquadPlayer && squadLookupStatus === 'not_found' && (
                        <View style={{ marginTop: 6, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 6, padding: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#b91c1c', flex: 1 }}>
                            Player account not found. Please ask the player to register first.
                          </Text>
                          <TouchableOpacity
                            onPress={() => switchRole('PLAYER')}
                            style={{ backgroundColor: '#0f2452', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                          >
                            <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>Register Player</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {!isSearchingSquadPlayer && (squadLookupStatus === 'not_verified' || squadLookupStatus === 'duplicate') && squadLookupError && (
                        <View style={{ marginTop: 6, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 6, padding: 8 }}>
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#b91c1c' }}>{squadLookupError}</Text>
                        </View>
                      )}

                      {!isSearchingSquadPlayer && squadLookupStatus === 'error' && (
                        <View style={{ marginTop: 6, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa', borderRadius: 6, padding: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#9a3412', flex: 1 }}>
                            {squadLookupError || 'Network error while searching players.'}
                          </Text>
                          <TouchableOpacity
                            onPress={() => setSquadSearchRetryTick((t) => t + 1)}
                            style={{ backgroundColor: '#ea580c', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                          >
                            <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>Retry</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {squadLookupStatus === 'idle' && fieldErrors.squadPlayerEmail ? (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.squadPlayerEmail}</Text>
                      ) : null}
                    </View>

                    {/* Row 2: Auto-Filled Read-Only Player Full Name, Phone, Masked Aadhaar */}
                    <FormRow isMobile={isMobile}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Player Full Name (Verified)</Text>
                        <TextInput
                          style={[styles.input, { marginBottom: 0, backgroundColor: '#f1f5f9', color: '#334155', fontWeight: '700' }]}
                          value={squadPlayerName}
                          editable={false}
                          placeholder="Auto-filled from registered account"
                          placeholderTextColor="#94a3b8"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Player Phone (10 Digits)</Text>
                        <View style={[styles.dynamicInputWrap, { backgroundColor: '#f1f5f9' }]}>
                          <View style={styles.phonePrefixBox}>
                            <Text style={styles.phonePrefixText}>+91</Text>
                          </View>
                          <TextInput
                            style={[styles.dynamicInputCore, { color: '#334155', fontWeight: '700' }]}
                            value={squadPlayerPhone}
                            editable={false}
                            placeholder="Auto-filled"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                      </View>
                    </FormRow>

                    <FormRow isMobile={isMobile} style={{ marginTop: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Player Aadhaar (Masked)</Text>
                        <View style={[styles.dynamicInputWrap, { backgroundColor: '#f1f5f9' }]}>
                          <View style={styles.aadhaarIconBox}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#b91c1c' }}>UIDAI</Text>
                          </View>
                          <TextInput
                            style={[styles.dynamicInputCore, { color: '#334155', fontWeight: '700' }]}
                            value={squadPlayerAadhaar}
                            editable={false}
                            placeholder="XXXX XXXX 1234"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                      </View>

                      <DropdownField
                        label="Squad Role"
                        value={squadPlayerRole}
                        options={dynamicPlayerRoles}
                        onSelect={setSquadPlayerRole}
                      />
                    </FormRow>

                    {/* Row 3: Add / Update Squad Button */}
                    <View style={{ marginTop: 10 }}>
                      <TouchableOpacity
                        disabled={!selectedSquadProfile || squadLookupStatus !== 'ready'}
                        style={[
                          styles.addPlayerBtn,
                          editingPlayerId && { backgroundColor: '#0284c7' },
                          (!selectedSquadProfile || squadLookupStatus !== 'ready') && { opacity: 0.5 }
                        ]}
                        onPress={handleAddPlayer}
                      >
                        <Text style={styles.addPlayerBtnText}>{editingPlayerId ? '✓ Update Player' : '+ Add to Squad'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {players.length > 0 && (
                    <View style={styles.playerListContainer}>
                      {players.map((p, index) => (
                        <View key={p.id} style={styles.playerItemRow}>
                          <View style={styles.playerNumBadge}>
                            <Text style={styles.playerNumText}>#{index + 1}</Text>
                          </View>
                          <View style={styles.playerItemDetails}>
                            <View style={styles.playerNameRoleRow}>
                              <Text style={styles.playerItemName}>{p.name}</Text>
                              <View style={styles.playerItemRoleBadge}>
                                <Text style={styles.playerItemRoleText}>{p.role}</Text>
                              </View>
                            </View>
                            <Text style={styles.playerItemEmail}>{p.email}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 }}>
                              {(p.phone || p.mobile) ? (
                                <Text style={{ fontSize: 11, color: '#0369a1', fontWeight: '600' }}>
                                  📞 +91 {p.phone || p.mobile}
                                </Text>
                              ) : null}
                              {p.aadhaar ? (
                                <Text style={{ fontSize: 11, color: '#991b1b', fontWeight: '600' }}>
                                  🆔 UIDAI: {p.aadhaar}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          <TouchableOpacity onPress={() => handleEditPlayer(p)} style={[styles.editBtn, editingPlayerId === p.id && styles.editBtnActive]}>
                            <Text style={styles.editBtnText}>✏️</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleRemovePlayer(p.id)} style={styles.removeBtn}>
                            <Text style={styles.removeBtnText}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                  {fieldErrors.squad && (
                    <Text style={[styles.fieldErrorText, { marginBottom: 6 }]}>⚠️ {fieldErrors.squad}</Text>
                  )}
                  </>
                  )}

                  {/* Verification & Password Setup */}
                  {renderVerificationAndPasswordBlock()}

                  <View ref={setFieldRef('agree')}>
                  <TouchableOpacity
                    style={styles.checkboxRow}
                    onPress={() => {
                      const next = !teamAgreed;
                      setTeamAgreed(next);
                      setFieldErrors((prev) => ({ ...prev, agree: next ? undefined : 'Please accept the declaration to proceed.' }));
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, teamAgreed && styles.checkboxChecked]}>
                      {teamAgreed && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I confirm that the team registration details provided are accurate.
                    </Text>
                  </TouchableOpacity>
                  {fieldErrors.agree && (
                    <Text style={[styles.fieldErrorText, { marginTop: -4, marginBottom: 6 }]}>⚠️ {fieldErrors.agree}</Text>
                  )}
                  </View>

                  <TouchableOpacity
                    style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
                    onPress={handleTeamSubmit}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#000000" size="small" />
                    ) : (
                      <Text style={styles.submitBtnText}>
                        Submit Team Registration
                      </Text>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {/* ========================================================= */}
              {/* 3. SCORER FORM */}
              {/* ========================================================= */}
              {activeRole === 'SCORER' && (
                <>
                  <View style={styles.sectionHeaderBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.sectionHeaderText}>📋 OFFICIAL SCORER ENROLLMENT</Text>
                      <TouchableOpacity onPress={handleDemoFill}>
                        <Text style={styles.demoFillLink}>{isDemoFilled ? '✕ Clear Demo' : '⚡ Demo Fill'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Row 1: Scorer Full Name (left) & Mobile Number (right) */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('name')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Scorer Full Name *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.name && styles.inputError]}
                        value={sName}
                        onChangeText={(val) => {
                          const { value, error } = processNameInput(val, 'Scorer Name');
                          setSName(value);
                          setFieldErrors((prev) => ({ ...prev, name: error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeSpaces(sName).toUpperCase();
                          if (normalized !== sName) setSName(normalized);
                          const err = validateNameValue(normalized, 'Scorer Name');
                          setFieldErrors((prev) => ({ ...prev, name: err || undefined }));
                        }}
                        onKeyPress={(e) => preventInvalidNameKey(e, sName)}
                        placeholder="e.g. M. ATHI LINGAM"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                      />
                      {fieldErrors.name && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.name}</Text>
                      )}
                      {/* Optional Captain & Wicket Keeper selection */}
                      {(activeRole as string) === 'PLAYER' && (
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          <TouchableOpacity
                            onPress={() => setPIsCaptain(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsCaptain ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsCaptain ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsCaptain ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsCaptain ? '#0f2452' : '#475569' }}>
                              Captain (Optional)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => setPIsWicketKeeper(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsWicketKeeper ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsWicketKeeper ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsWicketKeeper ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsWicketKeeper ? '#0f2452' : '#475569' }}>
                              Wicket Keeper (Optional)
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                    <View ref={setFieldRef('mobile')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Mobile Number *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.mobile && styles.inputError]}
                        value={sMobile}
                        onKeyPress={preventNonDigitKey}
                        onChange={(e: any) => {
                          if (Platform.OS === 'web' && e?.target && typeof e.target.value === 'string') {
                            const cleanedDom = formatPhone(e.target.value);
                            if (e.target.value !== cleanedDom) {
                              e.target.value = cleanedDom;
                            }
                          }
                        }}
                        onChangeText={(val) => {
                          const cleaned = formatPhone(val);
                          setSMobile(cleaned);
                          if (cleaned.length > 0 && !/^[6-9]/.test(cleaned)) {
                            setFieldErrors((prev) => ({ ...prev, mobile: 'Indian mobile number must start with 6, 7, 8, or 9.' }));
                          } else if (cleaned.length === 10) {
                            const res = validatePhone(cleaned, 'Mobile Number');
                            setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                          } else if (/[^0-9]/.test(val)) {
                            setFieldErrors((prev) => ({ ...prev, mobile: 'Mobile number must contain digits only (0-9).' }));
                          } else {
                            setFieldErrors((prev) => ({ ...prev, mobile: undefined }));
                          }
                        }}
                        onBlur={() => {
                          const res = validatePhone(sMobile, 'Mobile Number');
                          setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                        }}
                        placeholder="e.g. 9876543210"
                        keyboardType="number-pad"
                        placeholderTextColor="#94a3b8"
                        maxLength={10}
                      />
                      {fieldErrors.mobile && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.mobile}</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 2: Official Scorer Email */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('email')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Official Scorer Email *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.email && styles.inputError]}
                        value={sEmail}
                        onChangeText={(val) => {
                          const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                          setSEmail(sanitized);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailOnType(sanitized, 'Official Scorer Email');
                          setFieldErrors((prev) => ({ ...prev, email: err }));
                        }}
                        onBlur={() => {
                          if (sEmail) {
                            const err = validateEmailValue(sEmail, 'Official Scorer Email');
                            setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                          }
                        }}
                        placeholder="e.g. athilingam3336@gmail.com"
                        onKeyPress={preventSpaceKey}
                        keyboardType="email-address"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                      />
                      <EmailDomainSuggestions
                        value={sEmail}
                        onSelectDomain={(completed) => {
                          setSEmail(completed);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailValue(completed, 'Official Scorer Email');
                          setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                        }}
                      />
                      {fieldErrors.email && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.email}</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 3: Certification Level (left) & Taluk Jurisdiction (right) Dropdowns */}
                  <FormRow isMobile={isMobile}>
                    <DropdownField
                      label="Certification Level"
                      value={sLevel}
                      options={dynamicScorerLevels}
                      onSelect={setSLevel}
                    />
                    <DropdownField
                      label="Taluk Jurisdiction"
                      value={sTaluk}
                      options={dynamicTaluks}
                      onSelect={(val) => {
                        setSTaluk(val);
                        if (val !== 'Other') setSCustomTaluk('');
                        setFieldErrors((prev) => ({ ...prev, taluk: undefined }));
                      }}
                    />
                  </FormRow>

                  {/* Custom Taluk Input if "Other" is chosen */}
                  {sTaluk === 'Other' && (
                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('taluk')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Specify Scorer Taluk Name *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.taluk && styles.inputError]}
                          value={sCustomTaluk}
                          onKeyPress={(e) => preventInvalidTalukKey(e, sCustomTaluk)}
                          onChangeText={(val) => {
                            const { value, error } = processTalukInput(val);
                            setSCustomTaluk(value);
                            setFieldErrors((prev) => ({ ...prev, taluk: error }));
                          }}
                          placeholder="TYPE YOUR TALUK NAME HERE..."
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.taluk && (
                          <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.taluk}</Text>
                        )}
                      </View>
                    </FormRow>
                  )}

                  {/* Verification & Password Setup */}
                  {renderVerificationAndPasswordBlock()}

                  <View ref={setFieldRef('agree')}>
                  <TouchableOpacity
                    style={styles.checkboxRow}
                    onPress={() => {
                      const next = !sAgreed;
                      setSAgreed(next);
                      setFieldErrors((prev) => ({ ...prev, agree: next ? undefined : 'Please accept the declaration to proceed.' }));
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, sAgreed && styles.checkboxChecked]}>
                      {sAgreed && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I agree to abide by the official BCCI / TNCA and District Scorer Code of Conduct.
                    </Text>
                  </TouchableOpacity>
                  {fieldErrors.agree && (
                    <Text style={[styles.fieldErrorText, { marginTop: -4, marginBottom: 6 }]}>⚠️ {fieldErrors.agree}</Text>
                  )}
                  </View>

                  <TouchableOpacity
                    style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
                    onPress={handleScorerSubmit}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#000000" size="small" />
                    ) : (
                      <Text style={styles.submitBtnText}>
                        {isEmailVerified ? 'Submit Scorer Registration' : 'Verify Email & Submit Registration'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {/* ========================================================= */}
              {/* 4. UMPIRE FORM */}
              {/* ========================================================= */}
              {activeRole === 'UMPIRE' && (
                <>
                  <View style={styles.sectionHeaderBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.sectionHeaderText}>⚖️ OFFICIAL UMPIRE REGISTRATION & ACCREDITATION</Text>
                      <TouchableOpacity onPress={handleDemoFill}>
                        <Text style={styles.demoFillLink}>{isDemoFilled ? '✕ Clear Demo' : '⚡ Demo Fill'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Row 1: Umpire Full Name (left) & Mobile Number (right) */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('name')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Umpire Full Name *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.name && styles.inputError]}
                        value={uName}
                        onChangeText={(val) => {
                          const { value, error } = processNameInput(val, 'Umpire Name');
                          setUName(value);
                          setFieldErrors((prev) => ({ ...prev, name: error }));
                        }}
                        onBlur={() => {
                          const normalized = normalizeSpaces(uName).toUpperCase();
                          if (normalized !== uName) setUName(normalized);
                          const err = validateNameValue(normalized, 'Umpire Name');
                          setFieldErrors((prev) => ({ ...prev, name: err || undefined }));
                        }}
                        onKeyPress={(e) => preventInvalidNameKey(e, uName)}
                        placeholder="e.g. SUNDARARAJAN"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                      />
                      {fieldErrors.name && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.name}</Text>
                      )}
                      {/* Optional Captain & Wicket Keeper selection */}
                      {(activeRole as string) === 'PLAYER' && (
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          <TouchableOpacity
                            onPress={() => setPIsCaptain(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsCaptain ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsCaptain ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsCaptain ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsCaptain ? '#0f2452' : '#475569' }}>
                              Captain (Optional)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => setPIsWicketKeeper(prev => !prev)}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1.5,
                              borderColor: pIsWicketKeeper ? '#0f2452' : '#cbd5e1',
                              backgroundColor: pIsWicketKeeper ? '#eff6ff' : '#ffffff'
                            }}
                          >
                            <Text style={{ fontSize: 13 }}>{pIsWicketKeeper ? '☑' : '☐'}</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: pIsWicketKeeper ? '#0f2452' : '#475569' }}>
                              Wicket Keeper (Optional)
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                    <View ref={setFieldRef('mobile')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Mobile Number (10 Digits) *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.mobile && styles.inputError]}
                        value={uMobile}
                        onKeyPress={preventNonDigitKey}
                        onChange={(e: any) => {
                          if (Platform.OS === 'web' && e?.target && typeof e.target.value === 'string') {
                            const cleanedDom = formatPhone(e.target.value);
                            if (e.target.value !== cleanedDom) {
                              e.target.value = cleanedDom;
                            }
                          }
                        }}
                        onChangeText={(val) => {
                          const cleaned = formatPhone(val);
                          setUMobile(cleaned);
                          if (cleaned.length > 0 && !/^[6-9]/.test(cleaned)) {
                            setFieldErrors((prev) => ({ ...prev, mobile: 'Indian mobile number must start with 6, 7, 8, or 9.' }));
                          } else if (cleaned.length === 10) {
                            const res = validatePhone(cleaned, 'Mobile Number');
                            setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                          } else if (/[^0-9]/.test(val)) {
                            setFieldErrors((prev) => ({ ...prev, mobile: 'Mobile number must contain digits only (0-9).' }));
                          } else {
                            setFieldErrors((prev) => ({ ...prev, mobile: undefined }));
                          }
                        }}
                        onBlur={() => {
                          const res = validatePhone(uMobile, 'Mobile Number');
                          setFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                        }}
                        placeholder="e.g. 9876543210"
                        keyboardType="number-pad"
                        placeholderTextColor="#94a3b8"
                        maxLength={10}
                      />
                      {fieldErrors.mobile && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.mobile}</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 2: Official Umpire Email */}
                  <FormRow isMobile={isMobile}>
                    <View ref={setFieldRef('email')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Official Umpire Email *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.email && styles.inputError]}
                        value={uEmail}
                        onChangeText={(val) => {
                          const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                          setUEmail(sanitized);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailOnType(sanitized, 'Official Umpire Email');
                          setFieldErrors((prev) => ({ ...prev, email: err }));
                        }}
                        onBlur={() => {
                          if (uEmail) {
                            const err = validateEmailValue(uEmail, 'Official Umpire Email');
                            setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                          }
                        }}
                        placeholder="e.g. sundararajan.umpire@cfvd.org"
                        onKeyPress={preventSpaceKey}
                        keyboardType="email-address"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                      />
                      <EmailDomainSuggestions
                        value={uEmail}
                        onSelectDomain={(completed) => {
                          setUEmail(completed);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                          }
                          const err = validateEmailValue(completed, 'Official Umpire Email');
                          setFieldErrors((prev) => ({ ...prev, email: err || undefined }));
                        }}
                      />
                      {fieldErrors.email && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.email}</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 3: Certification/Qualification & Umpire Experience */}
                  <FormRow isMobile={isMobile}>
                    <DropdownField
                      label="Umpire Certification / Qualification *"
                      value={uQualification}
                      options={dynamicUmpireQualifications}
                      onSelect={setUQualification}
                    />
                    <View ref={setFieldRef('experience')} style={{ flex: 1 }}>
                      <Text style={styles.label}>Umpire Experience (Years) *</Text>
                      <TextInput
                        style={[styles.input, fieldErrors.experience && styles.inputError]}
                        value={uExperience}
                        onChangeText={(val) => {
                          const numeric = val.replace(/\D/g, '');
                          setUExperience(numeric);
                          const err = validateExperienceValue(numeric, 'Umpire Experience');
                          setFieldErrors((prev) => ({ ...prev, experience: err || undefined }));
                        }}
                        placeholder="e.g. 6"
                        keyboardType="numeric"
                        placeholderTextColor="#94a3b8"
                        maxLength={2}
                      />
                      {fieldErrors.experience && (
                        <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.experience}</Text>
                      )}
                    </View>
                  </FormRow>

                  {/* Row 4: District & State */}
                  <FormRow isMobile={isMobile}>
                    <DropdownField
                      label="District / Taluk *"
                      value={uDistrict}
                      options={dynamicTaluks}
                      onSelect={(val) => {
                        setUDistrict(val);
                        if (val !== 'Other') setUCustomDistrict('');
                        setFieldErrors((prev) => ({ ...prev, district: undefined }));
                      }}
                    />
                    <DropdownField
                      label="State *"
                      value={uState}
                      options={dynamicStates}
                      onSelect={setUState}
                    />
                  </FormRow>

                  {/* Custom District Input if "Other" is chosen */}
                  {uDistrict === 'Other' && (
                    <FormRow isMobile={isMobile}>
                      <View ref={setFieldRef('district')} style={{ flex: 1 }}>
                        <Text style={styles.label}>Specify District Name *</Text>
                        <TextInput
                          style={[styles.input, fieldErrors.district && styles.inputError]}
                          value={uCustomDistrict}
                          onKeyPress={(e) => preventInvalidTalukKey(e, uCustomDistrict)}
                          onChangeText={(val) => {
                            const { value, error } = processTalukInput(val, 'District name');
                            setUCustomDistrict(value);
                            setFieldErrors((prev) => ({ ...prev, district: error }));
                          }}
                          placeholder="TYPE YOUR DISTRICT NAME HERE..."
                          placeholderTextColor="#94a3b8"
                          autoCapitalize="characters"
                        />
                        {fieldErrors.district && (
                          <Text style={styles.fieldErrorText}>⚠️ {fieldErrors.district}</Text>
                        )}
                      </View>
                    </FormRow>
                  )}

                  {/* Toggle Optional Fields Button */}
                  <TouchableOpacity
                    style={styles.optionalToggleBtn}
                    onPress={() => setShowOptionalUmpireFields(!showOptionalUmpireFields)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.optionalToggleText}>
                      {showOptionalUmpireFields ? '▾ Hide Optional Profile Information' : '▸ Add Optional Profile Information (ID, Bio, Photos, Org)'}
                    </Text>
                  </TouchableOpacity>

                  {/* Optional Fields Section */}
                  {showOptionalUmpireFields && (
                    <View style={styles.optionalContainer}>
                      <FormRow isMobile={isMobile}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Umpire ID / Certification Number</Text>
                          <TextInput
                            style={styles.input}
                            value={uCertNumber}
                            onChangeText={setUCertNumber}
                            placeholder="e.g. TNCA-UMP-2024-042"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Years of Experience (Numeric)</Text>
                          <TextInput
                            style={styles.input}
                            value={uYearsOfExperience}
                            onChangeText={(val) => setUYearsOfExperience(val.replace(/\D/g, ''))}
                            placeholder="e.g. 6"
                            keyboardType="number-pad"
                            placeholderTextColor="#94a3b8"
                            maxLength={2}
                          />
                        </View>
                      </FormRow>

                      <FormRow isMobile={isMobile}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Previous Association / Organization</Text>
                          <TextInput
                            style={styles.input}
                            value={uPrevOrg}
                            onChangeText={setUPrevOrg}
                            placeholder="e.g. Tamil Nadu Cricket Association"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                        <DropdownField
                          label="Specialization"
                          value={uSpecialization}
                          options={UMPIRE_SPECIALIZATIONS}
                          onSelect={setUSpecialization}
                        />
                      </FormRow>

                      <FormRow isMobile={isMobile}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Profile Photo URL</Text>
                          <TextInput
                            style={styles.input}
                            value={uProfilePhoto}
                            onChangeText={setUProfilePhoto}
                            placeholder="https://example.com/photo.jpg"
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="none"
                          />
                        </View>
                      </FormRow>

                      <FormRow isMobile={isMobile}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Additional Information / Officiating Bio</Text>
                          <TextInput
                            style={[styles.input, { height: 60, textAlignVertical: 'top', paddingTop: 8 }]}
                            value={uAdditionalInfo}
                            onChangeText={setUAdditionalInfo}
                            placeholder="Tournaments officiated, awards, or special credentials..."
                            placeholderTextColor="#94a3b8"
                            multiline
                          />
                        </View>
                      </FormRow>
                    </View>
                  )}

                  {/* Verification & Password Setup */}
                  {renderVerificationAndPasswordBlock()}

                  <View ref={setFieldRef('agree')}>
                  <TouchableOpacity
                    style={styles.checkboxRow}
                    onPress={() => {
                      const next = !uAgreed;
                      setUAgreed(next);
                      setFieldErrors((prev) => ({ ...prev, agree: next ? undefined : 'Please accept the declaration to proceed.' }));
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, uAgreed && styles.checkboxChecked]}>
                      {uAgreed && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I hereby declare that all information furnished is true and I agree to abide by the official ICC / BCCI / TNCA and District Umpires Code of Conduct & Ethics.
                    </Text>
                  </TouchableOpacity>
                  {fieldErrors.agree && (
                    <Text style={[styles.fieldErrorText, { marginTop: -4, marginBottom: 6 }]}>⚠️ {fieldErrors.agree}</Text>
                  )}
                  </View>

                  <TouchableOpacity
                    style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
                    onPress={handleUmpireSubmit}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#000000" size="small" />
                    ) : (
                      <Text style={styles.submitBtnText}>
                        {isEmailVerified ? 'Submit Umpire Registration' : 'Verify Email & Submit Registration'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {/* Login link */}
              <View style={styles.loginPromptRow}>
                <Text style={styles.promptNormalText}>Already registered? </Text>
                <TouchableOpacity onPress={() => navigate('Login', { initialRole: activeRole })}>
                  <Text style={styles.loginLinkText}>Login Here →</Text>
                </TouchableOpacity>
              </View>

            </View>
          </View>
        </View>
      </ScrollView>

        {/* Global Reusable Dropdown Modal */}
        {pickerState && (
          <Modal
            visible={pickerState.visible}
            transparent
            animationType="fade"
            onRequestClose={() => setPickerState(null)}
          >
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setPickerState(null)}
            >
              <View style={styles.modalCard} onStartShouldSetResponder={() => true}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{pickerState.title}</Text>
                  <TouchableOpacity onPress={() => setPickerState(null)} style={styles.modalCloseBtn}>
                    <Text style={styles.modalCloseBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                  {pickerState.options.map((opt) => {
                    const isSelected = opt === pickerState.selectedValue;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                        onPress={() => {
                          pickerState.onSelect(opt);
                          setPickerState(null);
                        }}
                      >
                        <Text style={[styles.modalItemText, isSelected && styles.modalItemTextSelected]}>
                          {opt}
                        </Text>
                        {isSelected && <Text style={styles.modalCheckmark}>✓</Text>}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </TouchableOpacity>
          </Modal>
        )}

        {/* Cricket OTP Popup Modal (Virat Kohli Lord's Theme) */}
        <Modal
          visible={isOtpModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsOtpModalVisible(false)}
        >
          <View style={styles.cricketModalOverlay}>
            <View style={[styles.cricketModalCard, isDesktop ? styles.cricketCardDesktop : styles.cricketCardMobile]}>
              {isDesktop ? (
                <View style={styles.cricketDesktopBg}>
                  {/* Left Side: Virat Kohli Image sent by user */}
                  <View style={styles.cricketHeroImageContainer}>
                    <Image
                      source={require('../../../assets/virat_kohli_otp.png')}
                      style={styles.cricketHeroFullImage}
                      resizeMode="cover"
                    />
                    <View style={styles.cricketHeroTag}>
                      <View style={styles.cricketHeroPill}>
                        <Text style={styles.cricketHeroPillText}>🏏 OFFICIAL REGISTRATION</Text>
                      </View>
                      <Text style={styles.cricketHeroHeading}>CRICKET FEDERATION OF</Text>
                      <Text style={styles.cricketHeroSubheading}>VIRUDHUNAGAR DISTRICT</Text>
                    </View>
                  </View>

                  {/* Right Side Space: Email + OTP + Verify */}
                  <View style={styles.cricketRightPanel}>
                    <View style={styles.popupTopBar}>
                      <View>
                        <Text style={styles.popupTag}>SECURE VERIFICATION</Text>
                        <Text style={styles.popupTitle}>Email OTP Verification</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setIsOtpModalVisible(false)}
                        style={styles.popupCloseCircle}
                      >
                        <Text style={styles.popupCloseX}>✕</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.popupExplainer}>
                      We have dispatched a 6-digit verification OTP to your registered email address below. Enter it to verify:
                    </Text>

                    {/* Email Display & Edit Input */}
                    <View style={styles.popupInputGroup}>
                      <Text style={styles.popupInputLabel}>REGISTERED EMAIL ADDRESS</Text>
                      <View style={styles.popupEmailRow}>
                        <Text style={styles.popupEmailIcon}>✉️</Text>
                        <TextInput
                          style={styles.popupEmailInput}
                          value={popupEmail}
                          onChangeText={(val) => {
                            const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                            setPopupEmail(sanitized);
                            setTargetEmail(sanitized);
                          }}
                          placeholder="your.email@example.com"
                          placeholderTextColor="#94a3b8"
                          onKeyPress={preventSpaceKey}
                          keyboardType="email-address"
                          autoCapitalize="none"
                        />
                      </View>
                    </View>

                    {/* OTP 6-Digit Input */}
                    <View style={styles.popupInputGroup}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.popupInputLabel}>ENTER 6-DIGIT OTP</Text>
                        <Text style={styles.popupExpiryBadge}>Valid for 10 min</Text>
                      </View>
                      <TextInput
                        style={styles.popupOtpBox}
                        value={otpCode}
                        onChangeText={(val) => setOtpCode(val.replace(/\D/g, '').slice(0, 6))}
                        placeholder="• • • • • •"
                        placeholderTextColor="#475569"
                        keyboardType="number-pad"
                        maxLength={6}
                        autoFocus
                      />
                    </View>

                    {otpModalError && (
                      <View style={styles.popupErrorBox}>
                        <Text style={styles.popupErrorMsg}>⚠️ {otpModalError}</Text>
                        {otpModalError.includes('already registered') && (
                          <TouchableOpacity
                            style={{ marginTop: 8, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#f59e0b', borderRadius: 8, alignItems: 'center' }}
                            onPress={() => {
                              setIsOtpModalVisible(false);
                              navigate('Login', { initialRole: activeRole });
                            }}
                          >
                            <Text style={{ color: '#000000', fontWeight: '800', fontSize: 12 }}>Proceed to Login Screen ➔</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                    {otpModalSuccess && (
                      <View style={styles.popupSuccessBox}>
                        <Text style={styles.popupSuccessMsg}>{otpModalSuccess}</Text>
                      </View>
                    )}

                    {/* Verify Action Button */}
                    <TouchableOpacity
                      style={[
                        styles.popupVerifyButton,
                        (isVerifyingOtp || !otpCode.trim() || isEmailVerified) && styles.popupBtnDisabled
                      ]}
                      onPress={handleVerifyEmailOtp}
                      disabled={isVerifyingOtp || !otpCode.trim() || isEmailVerified}
                      activeOpacity={0.85}
                    >
                      {isVerifyingOtp ? (
                        <ActivityIndicator color="#000000" size="small" />
                      ) : (
                        <Text style={styles.popupVerifyButtonText}>
                          {isEmailVerified ? '✓ VERIFIED SUCCESSFULLY' : 'VERIFY OTP & CONTINUE ➔'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    {/* Footer: Resend & Help */}
                    <View style={styles.popupFooter}>
                      <Text style={styles.popupFooterText}>Didn't receive the OTP?</Text>
                      <TouchableOpacity
                        disabled={isSendingOtp || resendCooldown > 0}
                        onPress={() => handleSendEmailOtp()}
                      >
                        <Text
                          style={[
                            styles.popupResendAction,
                            (isSendingOtp || resendCooldown > 0) && styles.popupResendDisabled
                          ]}
                        >
                          {isSendingOtp
                            ? 'Sending code...'
                            : resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Resend OTP ↻'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ) : (
                /* Mobile Layout */
                <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
                  <View style={styles.mobileHeroImageWrap}>
                    <Image
                      source={require('../../../assets/virat_kohli_otp.png')}
                      style={styles.mobileHeroImage}
                      resizeMode="cover"
                    />
                    <TouchableOpacity
                      onPress={() => setIsOtpModalVisible(false)}
                      style={styles.mobileCloseCircle}
                    >
                      <Text style={styles.popupCloseX}>✕</Text>
                    </TouchableOpacity>
                    <View style={styles.mobileHeroOverlayTag}>
                      <Text style={styles.cricketHeroPillText}>🏏 CFVD CRICKET</Text>
                    </View>
                  </View>

                  <View style={styles.mobileFormBody}>
                    <Text style={styles.popupTag}>SECURE VERIFICATION</Text>
                    <Text style={styles.popupTitle}>Email OTP Verification</Text>
                    <Text style={styles.popupExplainer}>
                      We have sent a 6-digit verification code to your email. Enter below to verify:
                    </Text>

                    <View style={styles.popupInputGroup}>
                      <Text style={styles.popupInputLabel}>REGISTERED EMAIL ADDRESS</Text>
                      <View style={styles.popupEmailRow}>
                        <Text style={styles.popupEmailIcon}>✉️</Text>
                        <TextInput
                          style={styles.popupEmailInput}
                          value={popupEmail}
                          onChangeText={(val) => {
                            const sanitized = val.replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.@+-]/g, '').toLowerCase();
                            setPopupEmail(sanitized);
                            setTargetEmail(sanitized);
                          }}
                          placeholder="your.email@example.com"
                          placeholderTextColor="#94a3b8"
                          onKeyPress={preventSpaceKey}
                          keyboardType="email-address"
                          autoCapitalize="none"
                        />
                      </View>
                    </View>

                    <View style={styles.popupInputGroup}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.popupInputLabel}>ENTER 6-DIGIT OTP</Text>
                        <Text style={styles.popupExpiryBadge}>10 min</Text>
                      </View>
                      <TextInput
                        style={styles.popupOtpBox}
                        value={otpCode}
                        onChangeText={(val) => setOtpCode(val.replace(/\D/g, '').slice(0, 6))}
                        placeholder="• • • • • •"
                        placeholderTextColor="#475569"
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                    </View>

                    {otpModalError && (
                      <View style={styles.popupErrorBox}>
                        <Text style={styles.popupErrorMsg}>⚠️ {otpModalError}</Text>
                        {otpModalError.includes('already registered') && (
                          <TouchableOpacity
                            style={{ marginTop: 8, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#f59e0b', borderRadius: 8, alignItems: 'center' }}
                            onPress={() => {
                              setIsOtpModalVisible(false);
                              navigate('Login', { initialRole: activeRole });
                            }}
                          >
                            <Text style={{ color: '#000000', fontWeight: '800', fontSize: 12 }}>Proceed to Login Screen ➔</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                    {otpModalSuccess && (
                      <View style={styles.popupSuccessBox}>
                        <Text style={styles.popupSuccessMsg}>{otpModalSuccess}</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.popupVerifyButton,
                        (isVerifyingOtp || !otpCode.trim() || isEmailVerified) && styles.popupBtnDisabled
                      ]}
                      onPress={handleVerifyEmailOtp}
                      disabled={isVerifyingOtp || !otpCode.trim() || isEmailVerified}
                      activeOpacity={0.85}
                    >
                      {isVerifyingOtp ? (
                        <ActivityIndicator color="#000000" size="small" />
                      ) : (
                        <Text style={styles.popupVerifyButtonText}>
                          {isEmailVerified ? '✓ VERIFIED' : 'VERIFY OTP & CONTINUE ➔'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    <View style={styles.popupFooter}>
                      <Text style={styles.popupFooterText}>Didn't receive code?</Text>
                      <TouchableOpacity
                        disabled={isSendingOtp || resendCooldown > 0}
                        onPress={() => handleSendEmailOtp()}
                      >
                        <Text
                          style={[
                            styles.popupResendAction,
                            (isSendingOtp || resendCooldown > 0) && styles.popupResendDisabled
                          ]}
                        >
                          {isSendingOtp
                            ? 'Sending...'
                            : resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Resend OTP ↻'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {/* ========================================================= */}
        {/* OFFICIAL PENDING ADMIN VERIFICATION POPUP MODAL */}
        {/* ========================================================= */}
        <Modal
          visible={showApprovalPendingModal}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setShowApprovalPendingModal(false);
            navigate('Login', { initialRole: activeRole });
          }}
        >
          <View style={styles.approvalModalOverlay}>
            <View style={[
              styles.approvalModalCard,
              isDesktop ? styles.approvalCardDesktop : styles.approvalCardMobile
            ]}>
              {isDesktop ? (
                /* Desktop 2-Column Side-by-Side Layout */
                <View style={styles.approvalDesktopContainer}>
                  {/* Left Column: Full Authentic Cricket Hero Artwork (No Celebrity) */}
                  <View style={styles.approvalHeroImageContainer}>
                    <Image
                      source={require('../../../assets/cricket_verification_hero.png')}
                      style={styles.approvalHeroFullImage}
                      resizeMode="cover"
                    />
                    {/* Top Overlay Badge with App Logo */}
                    <View style={styles.approvalHeroTopOverlay}>
                      <Image
                        source={require('../../../assets/logo_transparent.png')}
                        style={styles.approvalAppLogo}
                        resizeMode="contain"
                      />
                      <View>
                        <Text style={styles.approvalFederationName}>CFVD OFFICIAL</Text>
                        <Text style={styles.approvalFederationSub}>CRICKET ASSOCIATION</Text>
                      </View>
                    </View>

                    {/* Bottom Overlay Info */}
                    <View style={styles.approvalHeroBottomOverlay}>
                      <View style={styles.approvalBadgePill}>
                        <Text style={styles.approvalBadgePillText}>🏏 OFFICIAL CRICKET VERIFICATION</Text>
                      </View>
                      <Text style={styles.approvalHeroTitle}>CRICKET FEDERATION OF</Text>
                      <Text style={styles.approvalHeroSubTitle}>VIRUDHUNAGAR DISTRICT</Text>
                    </View>
                  </View>

                  {/* Right Column: Scrollable Workflow & Verification Details */}
                  <View style={styles.approvalRightPanel}>
                    <ScrollView
                      showsVerticalScrollIndicator={true}
                      contentContainerStyle={styles.approvalRightScrollContent}
                    >
                      {/* Top Bar with Pending Pill & Close X */}
                      <View style={styles.approvalTopBarRow}>
                        <View style={styles.approvalStatusPill}>
                          <Text style={styles.approvalStatusPillText}>⏳ WAITING FOR ADMIN APPROVAL</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.approvalCloseCircle}
                          onPress={() => {
                            setShowApprovalPendingModal(false);
                            navigate('Login', { initialRole: activeRole });
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.approvalCloseX}>✕</Text>
                        </TouchableOpacity>
                      </View>

                      {/* Header Row */}
                      <View style={styles.approvalHeaderRow}>
                        <View style={styles.approvalIconCircle}>
                          <Text style={styles.approvalIconText}>🏏</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.approvalMainHeading}>Registration Submitted Successfully!</Text>
                          <Text style={styles.approvalSubHeading}>District Admin Verification in Progress</Text>
                        </View>
                      </View>

                      {/* 4-Step Verification Workflow Normal Diagram */}
                      <View style={styles.flowDiagramCard}>
                        <View style={styles.flowDiagramHeader}>
                          <Text style={styles.flowDiagramTitle}>HOW VERIFICATION WORKS (4 SIMPLE STEPS)</Text>
                          <Text style={styles.flowDiagramSubtitle}>
                            Track the progress of your {pendingApprovalData?.role ? pendingApprovalData.role.toLowerCase() : 'official'} account
                          </Text>
                        </View>

                        <View style={styles.flowStepsContainer}>
                          {/* Step 1 */}
                          <View style={styles.flowStepItem}>
                            <View style={[styles.flowStepIconCircle, styles.flowStepCompleted]}>
                              <Text style={styles.flowStepIcon}>✓</Text>
                            </View>
                            <Text style={styles.flowStepNum}>STEP 1</Text>
                            <Text style={styles.flowStepLabel}>Form Sent</Text>
                            <Text style={styles.flowStepStatusGreen}>Done</Text>
                          </View>

                          <View style={styles.flowArrowContainer}>
                            <Text style={styles.flowArrowText}>➔</Text>
                          </View>

                          {/* Step 2 */}
                          <View style={styles.flowStepItem}>
                            <View style={[styles.flowStepIconCircle, styles.flowStepActive]}>
                              <Text style={styles.flowStepIcon}>⏳</Text>
                            </View>
                            <Text style={styles.flowStepNum}>STEP 2</Text>
                            <Text style={styles.flowStepLabel}>Admin Review</Text>
                            <Text style={styles.flowStepStatusAmber}>Checking Now</Text>
                          </View>

                          <View style={styles.flowArrowContainer}>
                            <Text style={styles.flowArrowText}>➔</Text>
                          </View>

                          {/* Step 3 */}
                          <View style={styles.flowStepItem}>
                            <View style={[styles.flowStepIconCircle, styles.flowStepUpcoming]}>
                              <Text style={styles.flowStepIcon}>✉️</Text>
                            </View>
                            <Text style={styles.flowStepNum}>STEP 3</Text>
                            <Text style={styles.flowStepLabel}>Email Notice</Text>
                            <Text style={styles.flowStepStatusMuted}>Next</Text>
                          </View>

                          <View style={styles.flowArrowContainer}>
                            <Text style={styles.flowArrowText}>➔</Text>
                          </View>

                          {/* Step 4 */}
                          <View style={styles.flowStepItem}>
                            <View style={[styles.flowStepIconCircle, styles.flowStepUpcoming]}>
                              <Text style={styles.flowStepIcon}>🔑</Text>
                            </View>
                            <Text style={styles.flowStepNum}>STEP 4</Text>
                            <Text style={styles.flowStepLabel}>Login & Play</Text>
                            <Text style={styles.flowStepStatusMuted}>Ready 🏏</Text>
                          </View>
                        </View>
                      </View>

                      {/* Applicant Summary Card */}
                      {pendingApprovalData && (
                        <View style={styles.approvalDetailsCard}>
                          <View style={styles.approvalDetailRow}>
                            <Text style={styles.approvalDetailLabel}>Applicant Name:</Text>
                            <Text style={styles.approvalDetailVal}>{pendingApprovalData.name}</Text>
                          </View>
                          <View style={styles.approvalDetailRow}>
                            <Text style={styles.approvalDetailLabel}>Applied Role:</Text>
                            <Text style={styles.approvalDetailVal}>{pendingApprovalData.role}</Text>
                          </View>
                          {pendingApprovalData.certificationLevel && (
                            <View style={styles.approvalDetailRow}>
                              <Text style={styles.approvalDetailLabel}>Certification Level:</Text>
                              <Text style={[styles.approvalDetailVal, { color: '#d97706', fontWeight: '800' }]}>
                                🏅 {pendingApprovalData.certificationLevel}
                              </Text>
                            </View>
                          )}
                          {pendingApprovalData.taluk && (
                            <View style={styles.approvalDetailRow}>
                              <Text style={styles.approvalDetailLabel}>Jurisdiction / Taluk:</Text>
                              <Text style={styles.approvalDetailVal}>{pendingApprovalData.taluk}</Text>
                            </View>
                          )}
                          <View style={styles.approvalDetailRow}>
                            <Text style={styles.approvalDetailLabel}>Registered Email:</Text>
                            <Text style={styles.approvalDetailVal}>{pendingApprovalData.email}</Text>
                          </View>
                        </View>
                      )}

                      {/* Official Simple English Notice Box */}
                      <View style={styles.approvalNoticeBox}>
                        <View style={styles.approvalNoticeHeaderRow}>
                          <Text style={styles.approvalNoticeHeaderIcon}>📢</Text>
                          <Text style={styles.approvalNoticeHeading}>What Happens Next?</Text>
                        </View>
                        <Text style={styles.approvalNoticeEnglish}>
                          1. Your registration application has been submitted to the Cricket Federation of Virudhunagar District (CFVD).
                        </Text>
                        <Text style={[styles.approvalNoticeEnglish, { marginTop: 4 }]}>
                          2. District Administrators will verify your profile and credentials (usually within 24 hours).
                        </Text>
                        <Text style={[styles.approvalNoticeEnglish, { marginTop: 4, color: '#92400e', fontWeight: '700' }]}>
                          3. When approved, a confirmation email will arrive at {pendingApprovalData?.email || 'your registered email'}. You can then log in immediately.
                        </Text>
                      </View>

                      {/* Action Button */}
                      <View style={styles.approvalActionRow}>
                        <TouchableOpacity
                          style={styles.approvalPrimaryBtn}
                          onPress={() => {
                            setShowApprovalPendingModal(false);
                            navigate('Login', { initialRole: activeRole });
                          }}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.approvalPrimaryBtnText}>
                            Proceed to Login Portal →
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  </View>
                </View>
              ) : (
                /* Mobile Single-Column Scrollable Layout */
                <ScrollView
                  showsVerticalScrollIndicator={true}
                  contentContainerStyle={{ flexGrow: 1 }}
                >
                  {/* Top Mobile Hero Banner with Cricket Visual (No Celebrity) */}
                  <View style={styles.approvalMobileHeroWrap}>
                    <Image
                      source={require('../../../assets/cricket_verification_hero.png')}
                      style={styles.approvalMobileHeroImage}
                      resizeMode="cover"
                    />
                    <TouchableOpacity
                      onPress={() => {
                        setShowApprovalPendingModal(false);
                        navigate('Login', { initialRole: activeRole });
                      }}
                      style={styles.approvalMobileCloseCircle}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.approvalCloseX}>✕</Text>
                    </TouchableOpacity>
                    <View style={styles.approvalMobileTopOverlay}>
                      <Image
                        source={require('../../../assets/logo_transparent.png')}
                        style={styles.approvalAppLogo}
                        resizeMode="contain"
                      />
                      <View>
                        <Text style={styles.approvalFederationName}>CFVD OFFICIAL</Text>
                        <Text style={styles.approvalFederationSub}>CRICKET ASSOCIATION</Text>
                      </View>
                    </View>
                    <View style={styles.approvalMobileBottomOverlay}>
                      <View style={styles.approvalBadgePill}>
                        <Text style={styles.approvalBadgePillText}>⏳ WAITING FOR ADMIN APPROVAL</Text>
                      </View>
                      <Text style={styles.approvalHeroTitleMobile}>CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</Text>
                    </View>
                  </View>

                  {/* Body Content */}
                  <View style={styles.approvalBody}>
                    <View style={styles.approvalHeaderRow}>
                      <View style={styles.approvalIconCircle}>
                        <Text style={styles.approvalIconText}>🏏</Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.approvalMainHeading}>Registration Submitted Successfully!</Text>
                        <Text style={styles.approvalSubHeading}>District Admin Verification in Progress</Text>
                      </View>
                    </View>

                    {/* 4-Step Verification Workflow Normal Diagram */}
                    <View style={styles.flowDiagramCard}>
                      <View style={styles.flowDiagramHeader}>
                        <Text style={styles.flowDiagramTitle}>HOW VERIFICATION WORKS (4 SIMPLE STEPS)</Text>
                        <Text style={styles.flowDiagramSubtitle}>
                          Track the progress of your {pendingApprovalData?.role ? pendingApprovalData.role.toLowerCase() : 'official'} account
                        </Text>
                      </View>

                      <View style={styles.flowStepsContainer}>
                        {/* Step 1 */}
                        <View style={styles.flowStepItem}>
                          <View style={[styles.flowStepIconCircle, styles.flowStepCompleted]}>
                            <Text style={styles.flowStepIcon}>✓</Text>
                          </View>
                          <Text style={styles.flowStepNum}>STEP 1</Text>
                          <Text style={styles.flowStepLabel}>Form Sent</Text>
                          <Text style={styles.flowStepStatusGreen}>Done</Text>
                        </View>

                        <View style={styles.flowArrowContainer}>
                          <Text style={styles.flowArrowText}>➔</Text>
                        </View>

                        {/* Step 2 */}
                        <View style={styles.flowStepItem}>
                          <View style={[styles.flowStepIconCircle, styles.flowStepActive]}>
                            <Text style={styles.flowStepIcon}>⏳</Text>
                          </View>
                          <Text style={styles.flowStepNum}>STEP 2</Text>
                          <Text style={styles.flowStepLabel}>Admin Review</Text>
                          <Text style={styles.flowStepStatusAmber}>Checking Now</Text>
                        </View>

                        <View style={styles.flowArrowContainer}>
                          <Text style={styles.flowArrowText}>➔</Text>
                        </View>

                        {/* Step 3 */}
                        <View style={styles.flowStepItem}>
                          <View style={[styles.flowStepIconCircle, styles.flowStepUpcoming]}>
                            <Text style={styles.flowStepIcon}>✉️</Text>
                          </View>
                          <Text style={styles.flowStepNum}>STEP 3</Text>
                          <Text style={styles.flowStepLabel}>Email Notice</Text>
                          <Text style={styles.flowStepStatusMuted}>Next</Text>
                        </View>

                        <View style={styles.flowArrowContainer}>
                          <Text style={styles.flowArrowText}>➔</Text>
                        </View>

                        {/* Step 4 */}
                        <View style={styles.flowStepItem}>
                          <View style={[styles.flowStepIconCircle, styles.flowStepUpcoming]}>
                            <Text style={styles.flowStepIcon}>🔑</Text>
                          </View>
                          <Text style={styles.flowStepNum}>STEP 4</Text>
                          <Text style={styles.flowStepLabel}>Login & Play</Text>
                          <Text style={styles.flowStepStatusMuted}>Ready 🏏</Text>
                        </View>
                      </View>
                    </View>

                    {/* Applicant Summary Card */}
                    {pendingApprovalData && (
                      <View style={styles.approvalDetailsCard}>
                        <View style={styles.approvalDetailRow}>
                          <Text style={styles.approvalDetailLabel}>Applicant Name:</Text>
                          <Text style={styles.approvalDetailVal}>{pendingApprovalData.name}</Text>
                        </View>
                        <View style={styles.approvalDetailRow}>
                          <Text style={styles.approvalDetailLabel}>Applied Role:</Text>
                          <Text style={styles.approvalDetailVal}>{pendingApprovalData.role}</Text>
                        </View>
                        {pendingApprovalData.certificationLevel && (
                          <View style={styles.approvalDetailRow}>
                            <Text style={styles.approvalDetailLabel}>Certification Level:</Text>
                            <Text style={[styles.approvalDetailVal, { color: '#d97706', fontWeight: '800' }]}>
                              🏅 {pendingApprovalData.certificationLevel}
                            </Text>
                          </View>
                        )}
                        {pendingApprovalData.taluk && (
                          <View style={styles.approvalDetailRow}>
                            <Text style={styles.approvalDetailLabel}>Jurisdiction / Taluk:</Text>
                            <Text style={styles.approvalDetailVal}>{pendingApprovalData.taluk}</Text>
                          </View>
                        )}
                        <View style={styles.approvalDetailRow}>
                          <Text style={styles.approvalDetailLabel}>Registered Email:</Text>
                          <Text style={styles.approvalDetailVal}>{pendingApprovalData.email}</Text>
                        </View>
                      </View>
                    )}

                    {/* Official Simple English Notice Box */}
                    <View style={styles.approvalNoticeBox}>
                      <View style={styles.approvalNoticeHeaderRow}>
                        <Text style={styles.approvalNoticeHeaderIcon}>📢</Text>
                        <Text style={styles.approvalNoticeHeading}>What Happens Next?</Text>
                      </View>
                      <Text style={styles.approvalNoticeEnglish}>
                        1. Your registration application has been submitted to the Cricket Federation of Virudhunagar District (CFVD).
                      </Text>
                      <Text style={[styles.approvalNoticeEnglish, { marginTop: 4 }]}>
                        2. District Administrators will verify your profile and credentials (usually within 24 hours).
                      </Text>
                      <Text style={[styles.approvalNoticeEnglish, { marginTop: 4, color: '#92400e', fontWeight: '700' }]}>
                        3. When approved, a confirmation email will arrive at {pendingApprovalData?.email || 'your registered email'}. You can then log in immediately.
                      </Text>
                    </View>

                    {/* Action Button */}
                    <View style={styles.approvalActionRow}>
                      <TouchableOpacity
                        style={styles.approvalPrimaryBtn}
                        onPress={() => {
                          setShowApprovalPendingModal(false);
                          navigate('Login', { initialRole: activeRole });
                        }}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.approvalPrimaryBtnText}>
                          Proceed to Login Portal →
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      </View>
    </PickerContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    width: '100%',
    height: '100%',
    minHeight: '100%',
    position: 'relative',
    ...(Platform.OS === 'web' ? { overflow: 'hidden' as any } : {})
  },
  scrollView: {
    flex: 1,
    width: '100%',
    height: '100%',
    ...(Platform.OS === 'web' ? { overflowY: 'auto' as any } : {})
  },
  cornerExitBtn: {
    position: 'absolute',
    top: 14,
    left: 18,
    zIndex: 99,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#eab308',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5
  },
  cornerExitText: {
    color: '#eab308',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    flexWrap: 'wrap'
  },
  demoFillBtn: {
    backgroundColor: '#fef08a',
    borderColor: '#eab308',
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2
  },
  demoFillBtnText: {
    color: '#854d0e',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.3
  },
  demoFillLink: {
    color: '#b45309',
    fontWeight: '800',
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  logoContainer: { alignItems: 'center', marginBottom: 8, marginTop: 4 },
  logo: { width: 44, height: 44, marginBottom: 2 },
  mainTitle: { color: '#1e293b', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  mainSubtitle: { color: '#b45309', fontSize: 15, fontWeight: '900', letterSpacing: 1 },
  scroll: {
    flex: 1,
    width: '100%',
    height: '100%',
    ...(Platform.OS === 'web' ? { overflowY: 'auto' as any } : {})
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 24,
    paddingHorizontal: 14,
    paddingBottom: 120
  },
  layoutSplitWrapper: {
    width: '100%',
    maxWidth: 1140,
    alignItems: 'center'
  },
  layoutSplitDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 22
  },
  layoutSplitMobile: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12
  },
  leftBrandingSection: {
    width: 320,
    flexShrink: 0
  },
  leftBrandingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
    alignItems: 'center'
  },
  leftLogoContainer: {
    alignItems: 'center',
    marginBottom: 8
  },
  leftLogoImage: {
    width: 64,
    height: 64,
    marginBottom: 8
  },
  leftMainTitle: {
    color: '#1e293b',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    textAlign: 'center'
  },
  leftMainSubtitle: {
    color: '#b45309',
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 2
  },
  leftAffiliationPill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 6,
    marginBottom: 10
  },
  leftAffiliationText: {
    color: '#92400e',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  leftDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    width: '100%',
    marginVertical: 10
  },
  leftInfoBlock: {
    width: '100%'
  },
  leftInfoHeading: {
    color: '#0f172a',
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center'
  },
  leftInfoDescription: {
    color: '#64748b',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginBottom: 14
  },
  leftFeatureList: {
    gap: 8,
    marginBottom: 14
  },
  leftFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10
  },
  leftFeatureIcon: {
    fontSize: 16
  },
  leftFeatureTitle: {
    color: '#1e293b',
    fontSize: 11.5,
    fontWeight: '700'
  },
  leftFeatureSub: {
    color: '#64748b',
    fontSize: 10
  },
  leftContactBadge: {
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center'
  },
  leftContactLabel: {
    color: '#1e40af',
    fontSize: 10,
    fontWeight: '700'
  },
  leftContactVal: {
    color: '#3b82f6',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2
  },
  mobileTopLogoContainer: {
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 4
  },
  rightFormSection: {
    flex: 1,
    width: '100%',
    maxWidth: 720
  },
  cardTitleBlock: {
    flex: 1,
    minWidth: 180,
    marginRight: 10
  },
  roleDropdownWrapper: {
    minWidth: 180,
    maxWidth: 220
  },
  roleDropdownLabel: {
    color: '#475569',
    fontSize: 10.5,
    fontWeight: '700',
    marginBottom: 3
  },
  roleDropdownBtn: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  roleDropdownSelected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1
  },
  roleDropdownSelectedIcon: {
    fontSize: 14
  },
  roleDropdownSelectedText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '700'
  },
  roleDropdownChevron: {
    color: '#b45309',
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 6
  },
  cardContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    width: '100%'
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    width: '100%',
    maxWidth: 720,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6
  },
  title: { color: '#1e293b', fontSize: 17, fontWeight: 'bold' },
  subtitle: { color: '#64748b', fontSize: 11, marginTop: 1 },

  statusBanner: { padding: 6, borderRadius: 6, marginBottom: 8, borderWidth: 1 },
  statusError: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  statusSuccess: { backgroundColor: '#f0fdf4', borderColor: '#86efac' },
  statusInfo: { backgroundColor: '#eff6ff', borderColor: '#93c5fd' },
  statusText: { fontSize: 11.5, fontWeight: '600', textAlign: 'center' },
  statusTextError: { color: '#b91c1c' },
  statusTextSuccess: { color: '#15803d' },
  statusTextInfo: { color: '#1d4ed8' },

  roleTabsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'flex-end'
  },
  roleTab: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  roleTabActive: {
    backgroundColor: '#1e293b',
    borderColor: '#1e293b'
  },
  roleTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569'
  },
  roleTabTextActive: {
    color: '#ffffff',
    fontWeight: '800'
  },

  sectionHeaderBox: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 5,
    marginBottom: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#eab308'
  },
  sectionHeaderText: {
    color: '#0f172a',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.3
  },

  formRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6
  },
  label: { color: '#334155', fontSize: 11.5, marginBottom: 2, fontWeight: '700' },
  input: {
    backgroundColor: '#f8fafc',
    color: '#1e293b',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 12.5,
    height: 35
  },
  inputError: {
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2'
  },
  dynamicInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    height: 35,
    overflow: 'hidden'
  },
  dynamicInputSuccess: {
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4'
  },
  phonePrefixBox: {
    paddingHorizontal: 8,
    height: '100%',
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#cbd5e1'
  },
  phonePrefixText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155'
  },
  aadhaarIconBox: {
    paddingHorizontal: 8,
    height: '100%',
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#fca5a5'
  },
  dynamicInputCore: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 8,
    paddingVertical: 0,
    fontSize: 12.5,
    color: '#1e293b',
    fontWeight: '600'
  },
  validCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#16a34a',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6
  },
  validCheckText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900'
  },
  helperText: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2
  },
  fieldErrorText: {
    color: '#dc2626',
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 2
  },

  dropdownBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  dropdownText: {
    color: '#1e293b',
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1
  },
  dropdownChevron: {
    color: '#64748b',
    fontSize: 13,
    marginLeft: 4,
    fontWeight: 'bold'
  },

  cricketSummaryBadge: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
    marginTop: 2,
    borderLeftWidth: 3,
    borderLeftColor: '#d97706'
  },
  cricketSummaryText: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '600'
  },

  verifBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    padding: 8,
    marginVertical: 4
  },
  verifHelpText: {
    color: '#64748b',
    fontSize: 11,
    marginBottom: 6,
    lineHeight: 15
  },
  actionBtn: {
    backgroundColor: '#eab308',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
    alignItems: 'center'
  },
  actionText: {
    color: '#000000',
    fontWeight: 'bold',
    fontSize: 11.5,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  verifyBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    height: 35
  },
  verifyBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  verifiedCard: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 6,
    padding: 6,
    alignItems: 'center'
  },
  verifiedCardText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: 'bold'
  },
  passwordContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    alignItems: 'center',
    paddingRight: 10,
    height: 35
  },
  passwordInput: {
    flex: 1,
    color: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12.5
  },
  toggleText: {
    fontSize: 13
  },
  btnDisabled: {
    opacity: 0.6
  },

  squadHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  squadSectionTitle: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700'
  },
  autoFillBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4
  },
  autoFillBtnText: {
    color: '#1d4ed8',
    fontSize: 10.5,
    fontWeight: '800'
  },
  addPlayerContainer: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
    borderRadius: 6,
    marginBottom: 6
  },
  addPlayerBtn: {
    backgroundColor: '#1e293b',
    height: 35,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center'
  },
  addPlayerBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700'
  },
  playerListContainer: {
    marginBottom: 8,
    width: '100%'
  },
  playerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 5,
    borderRadius: 5,
    marginBottom: 3
  },
  playerNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6
  },
  playerNumText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569'
  },
  playerItemDetails: {
    flex: 1
  },
  playerNameRoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  playerItemName: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  playerItemRoleBadge: {
    backgroundColor: 'rgba(234, 179, 8, 0.2)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3
  },
  playerItemRoleText: {
    color: '#92400e',
    fontSize: 9.5,
    fontWeight: '800'
  },
  playerItemEmail: {
    fontSize: 10.5,
    color: '#64748b'
  },
  removeBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center'
  },
  removeBtnText: {
    color: '#ef4444',
    fontSize: 10,
    fontWeight: '900'
  },
  editBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  editBtnActive: {
    backgroundColor: '#dbeafe',
    borderColor: '#3b82f6'
  },
  editBtnText: {
    fontSize: 11
  },

  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 5,
    gap: 8
  },
  checkbox: {
    width: 17,
    height: 17,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff'
  },
  checkboxChecked: {
    backgroundColor: '#eab308',
    borderColor: '#ca8a04'
  },
  checkmark: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: 'bold'
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 11,
    color: '#475569',
    lineHeight: 15
  },

  submitBtn: {
    backgroundColor: '#eab308',
    paddingVertical: 9,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 4,
    shadowColor: '#eab308',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4
  },
  submitBtnDisabled: {
    backgroundColor: '#cbd5e1',
    shadowOpacity: 0
  },
  submitBtnText: {
    color: '#000000',
    fontWeight: 'bold',
    fontSize: 12.5,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },

  loginPromptRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  promptNormalText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '400'
  },
  loginLinkText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline'
  },

  // Modal Dropdown Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    width: '100%',
    maxWidth: 380,
    maxHeight: '75%',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 6
  },
  modalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  modalCloseBtn: {
    padding: 4
  },
  modalCloseBtnText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: 'bold'
  },
  modalList: {
    maxHeight: 280
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginVertical: 1.5
  },
  modalItemSelected: {
    backgroundColor: '#fef3c7'
  },
  modalItemText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500'
  },
  modalItemTextSelected: {
    color: '#92400e',
    fontWeight: '800'
  },
  modalCheckmark: {
    fontSize: 12,
    color: '#b45309',
    fontWeight: '900'
  },
  optionalToggleBtn: {
    backgroundColor: '#f8fafc',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
    alignItems: 'center'
  },
  optionalToggleText: {
    color: '#0284c7',
    fontSize: 11.5,
    fontWeight: '700'
  },
  optionalContainer: {
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8
  },

  // Cricket OTP Modal Styles (Virat Kohli Lord's Theme)
  cricketModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 10, 20, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  cricketModalCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#eab308',
    backgroundColor: '#0f172a',
    shadowColor: '#eab308',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 12
  },
  cricketCardDesktop: {
    width: 780,
    maxWidth: '96%',
    height: 480
  },
  cricketCardMobile: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%'
  },
  cricketDesktopBg: {
    width: '100%',
    height: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0a0f1d'
  },
  cricketHeroImageContainer: {
    width: '44%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#0a0f1d'
  },
  cricketHeroFullImage: {
    width: '100%',
    height: '100%'
  },
  cricketHeroTag: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: 'rgba(5, 10, 25, 0.45)'
  },
  cricketHeroPill: {
    backgroundColor: 'rgba(234, 179, 8, 0.9)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginBottom: 6
  },
  cricketHeroPillText: {
    color: '#000000',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5
  },
  cricketHeroHeading: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 4,
    textShadowOffset: { width: 1, height: 1 }
  },
  cricketHeroSubheading: {
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 4,
    textShadowOffset: { width: 1, height: 1 }
  },
  cricketRightPanel: {
    width: '56%',
    height: '100%',
    backgroundColor: 'rgba(10, 15, 29, 0.92)',
    paddingHorizontal: 22,
    paddingVertical: 18,
    justifyContent: 'space-between',
    borderLeftWidth: 1.5,
    borderLeftColor: 'rgba(234, 179, 8, 0.4)'
  },
  mobileHeroImageWrap: {
    width: '100%',
    height: 180,
    position: 'relative'
  },
  mobileHeroImage: {
    width: '100%',
    height: '100%'
  },
  mobileCloseCircle: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#eab308'
  },
  mobileHeroOverlayTag: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    backgroundColor: 'rgba(234, 179, 8, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4
  },
  mobileFormBody: {
    padding: 18,
    backgroundColor: '#0f172a'
  },
  popupTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  popupTag: {
    color: '#eab308',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 2
  },
  popupTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800'
  },
  popupCloseCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  popupCloseX: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: 'bold'
  },
  popupExplainer: {
    color: '#cbd5e1',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 4,
    marginBottom: 6
  },
  popupInputGroup: {
    marginVertical: 4
  },
  popupInputLabel: {
    color: '#94a3b8',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4
  },
  popupEmailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38
  },
  popupEmailIcon: {
    fontSize: 14,
    marginRight: 6
  },
  popupEmailInput: {
    flex: 1,
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600'
  },
  popupExpiryBadge: {
    color: '#eab308',
    fontSize: 10,
    fontWeight: '700'
  },
  popupOtpBox: {
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#eab308',
    borderRadius: 8,
    height: 44,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    color: '#fbbf24',
    letterSpacing: 8
  },
  popupErrorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 6,
    padding: 6,
    marginVertical: 4
  },
  popupErrorMsg: {
    color: '#fca5a5',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center'
  },
  popupSuccessBox: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: '#22c55e',
    borderRadius: 6,
    padding: 6,
    marginVertical: 4
  },
  popupSuccessMsg: {
    color: '#86efac',
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center'
  },
  popupVerifyButton: {
    backgroundColor: '#eab308',
    borderRadius: 8,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#eab308',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5
  },
  popupBtnDisabled: {
    backgroundColor: '#475569',
    shadowOpacity: 0
  },
  popupVerifyButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6
  },
  popupFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 6
  },
  popupFooterText: {
    color: '#94a3b8',
    fontSize: 11
  },
  popupResendAction: {
    color: '#eab308',
    fontSize: 11.5,
    fontWeight: '800',
    textDecorationLine: 'underline'
  },
  popupResendDisabled: {
    color: '#64748b',
    textDecorationLine: 'none'
  },

  // Official Admin Approval Pending Modal Styles
  approvalModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  approvalModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#f59e0b',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 15
  },
  approvalCardDesktop: {
    width: 860,
    maxWidth: '96%',
    height: 570,
    maxHeight: '92%'
  },
  approvalCardMobile: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%'
  },
  approvalDesktopContainer: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    height: '100%'
  },
  approvalHeroImageContainer: {
    width: '42%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#0a192f'
  },
  approvalHeroFullImage: {
    width: '100%',
    height: '100%'
  },
  approvalHeroTopOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.7)'
  },
  approvalHeroBottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.85)'
  },
  approvalHeroTitle: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 6
  },
  approvalHeroSubTitle: {
    color: '#fbbf24',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  approvalHeroTitleMobile: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 4
  },
  approvalRightPanel: {
    flex: 1,
    width: '58%',
    height: '100%',
    backgroundColor: '#ffffff'
  },
  approvalRightScrollContent: {
    padding: 18
  },
  approvalTopBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  approvalStatusPill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6
  },
  approvalStatusPillText: {
    color: '#b45309',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6
  },
  approvalCloseCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  approvalCloseX: {
    color: '#475569',
    fontSize: 13,
    fontWeight: 'bold'
  },
  approvalMobileHeroWrap: {
    width: '100%',
    height: 200,
    position: 'relative'
  },
  approvalMobileHeroImage: {
    width: '100%',
    height: '100%'
  },
  approvalMobileCloseCircle: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
    zIndex: 10
  },
  approvalMobileTopOverlay: {
    position: 'absolute',
    top: 8,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  approvalMobileBottomOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 10,
    right: 10
  },
  approvalAppLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1.5,
    borderColor: '#f59e0b'
  },
  approvalFederationName: {
    color: '#f59e0b',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  approvalFederationSub: {
    color: '#e2e8f0',
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  approvalBadgePill: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    alignSelf: 'flex-start'
  },
  approvalBadgePillText: {
    color: '#000000',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5
  },
  approvalBody: {
    padding: 16,
    backgroundColor: '#ffffff'
  },
  approvalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
  },
  approvalIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#fef3c7',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center'
  },
  approvalIconText: {
    fontSize: 20
  },
  approvalMainHeading: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800'
  },
  approvalSubHeading: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2
  },

  // 4-Step Flow Diagram Styles (Daylight Normal Diagram)
  flowDiagramCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14
  },
  flowDiagramHeader: {
    marginBottom: 10,
    alignItems: 'center'
  },
  flowDiagramTitle: {
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  flowDiagramSubtitle: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1
  },
  flowStepsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  flowStepItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 2
  },
  flowStepIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 4
  },
  flowStepCompleted: {
    backgroundColor: '#d1fae5',
    borderWidth: 1.5,
    borderColor: '#10b981'
  },
  flowStepActive: {
    backgroundColor: '#fef3c7',
    borderWidth: 2,
    borderColor: '#f59e0b'
  },
  flowStepUpcoming: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  flowStepIcon: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a'
  },
  flowStepCheckBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#10b981',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center'
  },
  flowStepCheckText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900'
  },
  flowStepWaitBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#f59e0b',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center'
  },
  flowStepWaitText: {
    fontSize: 8
  },
  flowStepNum: {
    color: '#94a3b8',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  flowStepLabel: {
    color: '#0f172a',
    fontSize: 9.5,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 2
  },
  flowStepStatusGreen: {
    color: '#059669',
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 2
  },
  flowStepStatusAmber: {
    color: '#d97706',
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 2
  },
  flowStepStatusMuted: {
    color: '#94a3b8',
    fontSize: 8.5,
    fontWeight: '600',
    marginTop: 2
  },
  flowArrowContainer: {
    paddingHorizontal: 2,
    marginBottom: 16
  },
  flowArrowText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '900'
  },

  // Applicant Summary Card (Daylight)
  approvalDetailsCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    gap: 6
  },
  approvalDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  approvalDetailLabel: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600'
  },
  approvalDetailVal: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '700'
  },

  // Official English Notice Box (Daylight Amber/Yellow)
  approvalNoticeBox: {
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde047',
    padding: 12,
    marginBottom: 16
  },
  approvalNoticeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4
  },
  approvalNoticeHeaderIcon: {
    fontSize: 14
  },
  approvalNoticeHeading: {
    color: '#92400e',
    fontSize: 12,
    fontWeight: '800'
  },
  approvalNoticeEnglish: {
    color: '#475569',
    fontSize: 11,
    lineHeight: 16
  },
  approvalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end'
  },
  approvalPrimaryBtn: {
    backgroundColor: '#f59e0b',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%'
  },
  approvalPrimaryBtnText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5
  }
});
