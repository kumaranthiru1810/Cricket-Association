/**
 * mobile_frontend/src/layouts/Header.tsx
 *
 * Clean, light, accessible Header / Navbar + 4-column Mega Menu for CFVD.
 * White/cream surface, #F5B800 yellow accent, #8A6400 dark yellow text, #171717 ink.
 * Compacts after 80px scroll with a 2px yellow bottom line.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  TouchableOpacity,
  Platform,
  Dimensions,
  StatusBar,
} from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppNavigation } from '../navigation/AppNavigator';
import {
  getCurrentUser,
  setCurrentUser,
  setAuthToken,
  logoutAndClearAllSessions,
  resolveImageUrl,
} from '../services/api';
import { Ionicons } from '@expo/vector-icons';
import GlobalSearchModal from '../components/common/GlobalSearchModal';
import { PORTAL_COLORS, PORTAL_FONTS } from '../theme/portalTheme';
import { MOTION_EASING_CSS, useReducedMotion } from '../utils/motion';

const IMG_LOGO = require('../../assets/logo_transparent.png');

let pendingHomeScrollSection: string | null = null;

export function setPendingHomeScrollSection(secName: string | null): void {
  pendingHomeScrollSection = secName;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      if (secName) {
        window.sessionStorage.setItem('cfvd_pending_scroll_section', secName);
      } else {
        window.sessionStorage.removeItem('cfvd_pending_scroll_section');
      }
    } catch (_e) {}
  }
}

export function consumePendingHomeScrollSection(): string | null {
  let target = pendingHomeScrollSection;
  pendingHomeScrollSection = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem('cfvd_pending_scroll_section');
      if (stored) {
        if (!target) target = stored;
        window.sessionStorage.removeItem('cfvd_pending_scroll_section');
      }
    } catch (_e) {}
  }
  return target;
}

export interface HeaderProps {
  sessionUser?: any;
  onLogout?: () => void;
  onNavigateToUserPortal?: () => void;
  scrollToSection?: (secName: string) => void;
  onSelectCategory?: (category: any) => void;
  onScrollToTop?: () => void;
  isMobile?: boolean;
  mobileNavOpen?: boolean;
  setMobileNavOpen?: (open: boolean) => void;
  activeNav?: string;
  onSelectNav?: (navId: string) => void;
  compactHeader?: boolean;
}

interface MegaColumn {
  heading: string;
  items: Array<{ label: string; desc: string; onPress: () => void }>;
}

export const Header: React.FC<HeaderProps> = ({
  sessionUser: propSessionUser,
  onLogout: propOnLogout,
  onNavigateToUserPortal: propOnNavigateToUserPortal,
  scrollToSection: propScrollToSection,
  onSelectCategory: _propOnSelectCategory,
  onScrollToTop: propOnScrollToTop,
  isMobile: propIsMobile,
  mobileNavOpen: propMobileNavOpen,
  setMobileNavOpen: propSetMobileNavOpen,
  activeNav: propActiveNav,
  onSelectNav: propOnSelectNav,
  compactHeader = false,
}) => {
  const { navigate } = useAppNavigation();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const topInset =
    Platform.OS === 'web'
      ? 0
      : Platform.OS === 'android'
        ? Math.max(insets.top, StatusBar.currentHeight || 0, 24)
        : Math.max(insets.top, 20);

  const pathname = usePathname();
  const [internalActiveNav, setInternalActiveNav] = useState<string>('home');
  const activeNav = propActiveNav !== undefined ? propActiveNav : (pathname?.startsWith('/cfvd') ? 'cfvd' : internalActiveNav);

  // Inject Left-to-Right Hover Underline CSS for Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'cfvd-nav-underline-hover-css';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .cfvd-nav-link {
        position: relative !important;
        cursor: pointer !important;
        overflow: visible !important;
      }
      .cfvd-nav-underline {
        position: absolute !important;
        bottom: 0 !important;
        left: 0 !important;
        width: 100% !important;
        height: 3px !important;
        background-color: #f5c43d !important;
        border-radius: 2px 2px 0 0 !important;
        transform: scaleX(0) !important;
        transform-origin: left !important;
        transition: transform 0.28s cubic-bezier(0.25, 1, 0.5, 1) !important;
        pointer-events: none !important;
      }
      .cfvd-nav-link:hover .cfvd-nav-underline,
      .cfvd-nav-link.cfvd-nav-active .cfvd-nav-underline {
        transform: scaleX(1) !important;
      }
      .cfvd-nav-link:hover .cfvd-nav-text,
      .cfvd-nav-link.cfvd-nav-active .cfvd-nav-text {
        color: #ffffff !important;
        transition: color 0.18s ease !important;
      }
      .cfvd-nav-link:hover .cfvd-nav-icon,
      .cfvd-nav-link.cfvd-nav-active .cfvd-nav-icon {
        color: #f5c43d !important;
        transition: color 0.18s ease !important;
      }
    `;
    document.head.appendChild(style);
  }, []);

  // Search Modal state
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  // CFVD Dropdown state (Desktop & Mobile)
  const [cfvdDropdownOpen, setCfvdDropdownOpen] = useState(false);
  const [mobileCfvdOpen, setMobileCfvdOpen] = useState(false);
  // Account Icon Dropdown state
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const CFVD_DROPDOWN_ITEMS = [
    { label: 'About', route: '/cfvd/about', icon: 'information-circle-outline' },
    { label: 'Our Story', route: '/cfvd/our-story', icon: 'book-outline' },
    { label: 'Office Bearers', route: '/cfvd/office-bearers', icon: 'people-outline' },
    { label: 'Apex Council', route: '/cfvd/apex-council', icon: 'shield-checkmark-outline' },
    { label: 'Infrastructure', route: '/cfvd/infrastructure', icon: 'business-outline' }
  ] as const;

  const handleOpenCfvdPage = (route: string) => {
    setCfvdDropdownOpen(false);
    setMobileCfvdOpen(false);
    setIsNavOpen(false);
    setInternalActiveNav('cfvd');
    if (propOnSelectNav) propOnSelectNav('cfvd');
    router.push(route as any);
  };

  // Screen Width for responsive layout if not provided via props
  const [windowWidth, setWindowWidth] = useState(Dimensions.get('window').width);
  const isMobile = propIsMobile !== undefined ? propIsMobile : windowWidth < 900;
  const isSmallMobile = windowWidth < 400;

  useEffect(() => {
    if (propIsMobile !== undefined) return;
    const sub = Dimensions.addEventListener('change', ({ window }: { window: any }) => {
      setWindowWidth(window.width);
    });
    return () => sub?.remove();
  }, [propIsMobile]);

  const [internalUser, setInternalUser] = useState<any>(() => getCurrentUser());
  const user = propSessionUser !== undefined ? propSessionUser : internalUser;

  const [internalNavOpen, setInternalNavOpen] = useState(false);
  const isNavOpen = propMobileNavOpen !== undefined ? propMobileNavOpen : internalNavOpen;
  const setIsNavOpen = propSetMobileNavOpen || setInternalNavOpen;

  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const headerRef = useRef<any>(null);

  // Close Mega Menu / CFVD Dropdown on Esc or outside click (web)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || (!megaMenuOpen && !cfvdDropdownOpen)) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMegaMenuOpen(false);
        setCfvdDropdownOpen(false);
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      const rootEl = headerRef.current;
      if (rootEl && typeof rootEl.contains === 'function' && !rootEl.contains(e.target as Node)) {
        setMegaMenuOpen(false);
        setCfvdDropdownOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [megaMenuOpen, cfvdDropdownOpen]);

  const handleNavClick = (navId: string, action: () => void) => {
    setInternalActiveNav(navId);
    if (propOnSelectNav) propOnSelectNav(navId);
    setMegaMenuOpen(false);
    setCfvdDropdownOpen(false);
    setIsNavOpen(false);
    action();
  };

  const handleScrollToTop = () => {
    setMegaMenuOpen(false);
    setCfvdDropdownOpen(false);
    setIsNavOpen(false);
    if (propOnScrollToTop && !pathname?.startsWith('/cfvd')) {
      propOnScrollToTop();
      return;
    }
    setPendingHomeScrollSection('home');
    navigate('Home');
  };

  const handleScrollToSection = (secName: string) => {
    setMegaMenuOpen(false);
    setCfvdDropdownOpen(false);
    setIsNavOpen(false);
    if (propScrollToSection) {
      propScrollToSection(secName);
      return;
    }
    setPendingHomeScrollSection(secName);
    navigate('Home');
  };

  const handleLogout = async () => {
    try {
      await logoutAndClearAllSessions();
    } catch (_e) {}
    setAuthToken(null);
    setCurrentUser(null);
    setInternalUser(null);
    if (propOnLogout) {
      try {
        propOnLogout();
      } catch (_e) {}
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = '/';
      return;
    }
    navigate('Home');
  };

  const handleNavigateToUserPortal = () => {
    if (propOnNavigateToUserPortal) {
      propOnNavigateToUserPortal();
      return;
    }
    if (!user) return;
    const role = (user.role || '').toUpperCase();
    const isSuperAdmin = Boolean(user.is_super_admin || role === 'SUPER_ADMIN');
    if (isSuperAdmin) navigate('SuperAdmin');
    else if (role === 'ADMIN') navigate('Admin');
    else if (role === 'SCORER') navigate('Scorer', { user });
    else if (role === 'UMPIRE') navigate('Umpire', { user });
    else if (role === 'PLAYER') navigate('Player', { user, playerName: user.name });
    else if (role === 'COACH' || role === 'TEAM') navigate('Team', { user, teamName: user.teamName });
    else navigate('Login');
  };

  const megaColumns: MegaColumn[] = [
    {
      heading: 'League',
      items: [
        {
          label: 'Sanctioned Tournaments',
          desc: 'District divisions and fixtures',
          onPress: () => handleNavClick('tournaments', () => handleScrollToSection('tournaments')),
        },
        {
          label: 'Points Table',
          desc: 'Official standings and NRR',
          onPress: () => handleNavClick('pointsTable', () => handleScrollToSection('pointsTable')),
        },
        {
          label: 'Championship Tree',
          desc: '5-stage progression roadmap',
          onPress: () => handleNavClick('roadmap', () => handleScrollToSection('roadmap')),
        },
        {
          label: 'Office Bearers',
          desc: 'Tournament committee roster',
          onPress: () => handleNavClick('committee', () => handleScrollToSection('committee')),
        },
      ],
    },
    {
      heading: 'Match Centre',
      items: [
        {
          label: 'Live & Next Matches',
          desc: 'Ball-by-ball scores and schedules',
          onPress: () => handleNavClick('matchCentre', () => handleScrollToSection('matchCentre')),
        },
        {
          label: 'Player Records',
          desc: 'Batting, bowling and milestone leaders',
          onPress: () => handleNavClick('stats', () => handleScrollToSection('stats')),
        },
        {
          label: 'District Grounds',
          desc: 'Approved turf and matting venues',
          onPress: () => handleNavClick('grounds', () => handleScrollToSection('grounds')),
        },
        {
          label: 'Media & Notices',
          desc: 'Official circulars and announcements',
          onPress: () => handleNavClick('news', () => handleScrollToSection('news')),
        },
      ],
    },
    {
      heading: 'Player Portal',
      items: [
        {
          label: 'Player Sign In',
          desc: 'Access ratings and match stats',
          onPress: () => handleNavClick('login', () => navigate('Login')),
        },
        {
          label: 'Player Registration',
          desc: 'Register for CFVD district trials',
          onPress: () => handleNavClick('register', () => navigate('Registration')),
        },
        {
          label: 'Team Portal',
          desc: 'Manage squads and affiliations',
          onPress: () => handleNavClick('team', () => navigate('Registration', { initialRole: 'TEAM' })),
        },
        {
          label: 'Official Scorer Login',
          desc: 'Live scoring console access',
          onPress: () => handleNavClick('scorer', () => navigate('Login', { initialRole: 'SCORER' })),
        },
      ],
    },
    {
      heading: 'About',
      items: [
        {
          label: 'CFVD Heritage',
          desc: 'District cricket governance since 1985',
          onPress: () => handleNavClick('about', () => handleScrollToSection('about')),
        },
        {
          label: 'Colleges & Academy',
          desc: 'Affiliated institutional programs',
          onPress: () => handleNavClick('academy', () => handleScrollToSection('academy')),
        },
        {
          label: 'Contact Secretariat',
          desc: 'Submit inquiries to Virudhunagar HQ',
          onPress: () => handleNavClick('contact', () => handleScrollToSection('contact')),
        },
        {
          label: 'Admin Console',
          desc: 'Authorized association officers',
          onPress: () => handleNavClick('admin', () => navigate('AdminLogin')),
        },
      ],
    },
  ];

  const primaryNavLinks = [
    { id: 'home', label: 'Home', onPress: () => handleNavClick('home', handleScrollToTop) },
    { id: 'matchCentre', label: 'Match Centre', onPress: () => handleNavClick('matchCentre', () => handleScrollToSection('matchCentre')) },
    { id: 'tournaments', label: 'Tournaments', onPress: () => handleNavClick('tournaments', () => handleScrollToSection('tournaments')) },
    { id: 'pointsTable', label: 'Standings', onPress: () => handleNavClick('pointsTable', () => handleScrollToSection('pointsTable')) },
    { id: 'stats', label: 'Records', onPress: () => handleNavClick('stats', () => handleScrollToSection('stats')) },
  ];

  const megaPanelAnimStyle: any =
    Platform.OS === 'web'
      ? {
          transitionProperty: 'opacity, transform',
          transitionDuration: reducedMotion ? '0ms' : '180ms',
          transitionTimingFunction: MOTION_EASING_CSS,
          opacity: megaMenuOpen ? 1 : 0,
          transform: reducedMotion ? 'none' : megaMenuOpen ? 'translateY(0px)' : 'translateY(-8px)',
        }
      : {};

  return (
    <View
      ref={headerRef}
      style={[
        styles.header,
        compactHeader && styles.headerCompact,
        { paddingTop: topInset },
      ]}
    >
      <View style={[styles.headerInner, compactHeader && styles.headerInnerCompact, isMobile && styles.headerInnerMobile]}>
        {/* Brand Block */}
        <TouchableOpacity
          style={[styles.brandBlock, isMobile && { flex: 1, minWidth: 0 }]}
          onPress={handleScrollToTop}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="CFVD Home"
        >
          <Image
            source={IMG_LOGO}
            style={[styles.brandLogo, compactHeader && styles.brandLogoCompact, isMobile && styles.brandLogoMobile]}
            resizeMode="contain"
          />
          <View style={[styles.brandTextBlock, isMobile && { flex: 1, minWidth: 0 }]}>
            <Text style={[styles.brandTitleMain, isSmallMobile && { fontSize: 12.5 }]} numberOfLines={1}>
              {isSmallMobile ? 'CFVD CRICKET' : 'CRICKET FEDERATION'}
            </Text>
            <Text style={[styles.brandTitleSub, isSmallMobile && { fontSize: 9.5 }]} numberOfLines={1}>
              OF VIRUDHUNAGAR DISTRICT
            </Text>
          </View>
        </TouchableOpacity>

        {/* Desktop Primary Nav + Mega Menu Toggle */}
        {!isMobile && (
          <View style={styles.navLinks}>
            {primaryNavLinks.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={item.onPress}
                  style={[styles.navLink, isActive && styles.navLinkActive]}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.navLinkText, isActive && styles.navLinkTextActive]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}

            <View style={{ position: 'relative' }}>
              <TouchableOpacity
                onPress={() => setCfvdDropdownOpen((prev) => !prev)}
                style={[styles.navLink, (cfvdDropdownOpen || activeNav === 'cfvd') && styles.navLinkActive, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityState={{ expanded: cfvdDropdownOpen }}
              >
                <Text style={[styles.navLinkText, (cfvdDropdownOpen || activeNav === 'cfvd') && styles.navLinkTextActive]}>CFVD</Text>
                <Ionicons
                  name={cfvdDropdownOpen ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={(cfvdDropdownOpen || activeNav === 'cfvd') ? PORTAL_COLORS.yellowDarkText : PORTAL_COLORS.grey}
                />
              </TouchableOpacity>

              {cfvdDropdownOpen && (
                <View
                  style={{
                    position: 'absolute',
                    top: 42,
                    left: 0,
                    minWidth: 210,
                    backgroundColor: '#ffffff',
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: PORTAL_COLORS.border,
                    paddingVertical: 6,
                    zIndex: 999,
                    ...(Platform.OS === 'web'
                      ? ({ boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)' } as any)
                      : { elevation: 8 })
                  }}
                >
                  {CFVD_DROPDOWN_ITEMS.map((item) => {
                    const isItemSelected = pathname === item.route;
                    return (
                      <TouchableOpacity
                        key={item.route}
                        onPress={() => handleOpenCfvdPage(item.route)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          backgroundColor: isItemSelected ? PORTAL_COLORS.yellowSoft : 'transparent'
                        }}
                        activeOpacity={0.75}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <Ionicons name={item.icon as any} size={15} color={isItemSelected ? PORTAL_COLORS.yellowDarkText : PORTAL_COLORS.ink} />
                          <Text style={{ fontSize: 13, fontWeight: isItemSelected ? '800' : '700', color: isItemSelected ? PORTAL_COLORS.yellowDarkText : PORTAL_COLORS.ink }}>{item.label}</Text>
                        </View>
                        {isItemSelected && (
                          <Ionicons name="arrow-forward" size={14} color={PORTAL_COLORS.yellowDarkText} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}

        {/* Right Actions */}
        <View style={[styles.navActions, { flexShrink: 0 }]}>
          <TouchableOpacity
            onPress={() => setSearchModalOpen(true)}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Search players, teams and matches"
          >
            <Ionicons name="search-outline" size={18} color={PORTAL_COLORS.ink} />
          </TouchableOpacity>

          {!isMobile && user ? (
            <View style={styles.accountMenuWrapper}>
              <TouchableOpacity
                style={styles.accountIconBtn}
                onPress={() => setAccountMenuOpen((prev) => !prev)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Account menu"
              >
                {(() => {
                  const rawPhoto =
                    user.photo ||
                    user.image_path ||
                    user.profile_photo ||
                    user.avatar ||
                    user.player_details?.photo ||
                    user.player_details?.image_path ||
                    '';
                  const photoUri = rawPhoto
                    ? (String(rawPhoto).startsWith('data:') ? String(rawPhoto) : (resolveImageUrl(String(rawPhoto)) || ''))
                    : '';
                  return photoUri ? (
                    <Image
                      source={{ uri: photoUri }}
                      style={{ width: 38, height: 38, borderRadius: 19 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Ionicons name="person-circle-outline" size={23} color="#f5c43d" />
                  );
                })()}
              </TouchableOpacity>

              {accountMenuOpen && (
                <View style={styles.accountDropdownMenu}>
                  <View style={styles.accountDropdownHeader}>
                    <Text style={styles.accountDropdownName} numberOfLines={1}>
                      {user.name || user.email || 'User'}
                    </Text>
                    <View style={styles.accountDropdownRoleBadge}>
                      <Text style={styles.accountDropdownRoleText}>
                        {(user.role || 'USER').toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.accountDropdownItem}
                    onPress={() => {
                      setAccountMenuOpen(false);
                      handleNavigateToUserPortal();
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="speedometer-outline" size={15} color="#f5c43d" style={{ marginRight: 8 }} />
                    <Text style={styles.accountDropdownItemText}>Dashboard</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.accountDropdownItem, { borderBottomWidth: 0 }]}
                    onPress={() => {
                      setAccountMenuOpen(false);
                      handleLogout();
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="log-out-outline" size={15} color="#ef4444" style={{ marginRight: 8 }} />
                    <Text style={[styles.accountDropdownItemText, { color: '#ef4444' }]}>Logout</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : !user && !isSmallMobile ? (
            <TouchableOpacity onPress={() => navigate('Login')} style={styles.loginBtn} activeOpacity={0.85}>
              <Text style={styles.loginBtnText}>Sign In</Text>
            </TouchableOpacity>
          ) : null}

          {isMobile && (
            <TouchableOpacity
              onPress={() => setIsNavOpen(!isNavOpen)}
              style={styles.menuBtn}
              accessibilityRole="button"
              accessibilityLabel={isNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              <Ionicons name={isNavOpen ? 'close' : 'menu'} size={22} color={PORTAL_COLORS.ink} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Dedicated Mobile Logged-In Utility Bar (prevents header title truncation on narrow devices) */}
      {isMobile && user && (
        <View
          style={{
            width: '100%',
            paddingHorizontal: 14,
            paddingVertical: 6,
            backgroundColor: '#f8fafc',
            borderTopWidth: 1,
            borderTopColor: PORTAL_COLORS.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            zIndex: 250
          }}
        >
          <TouchableOpacity
            onPress={handleNavigateToUserPortal}
            style={[styles.portalBtn, { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 }]}
            activeOpacity={0.85}
          >
            <Ionicons name="person-circle-outline" size={16} color={PORTAL_COLORS.yellowDarkText} />
            <Text style={styles.portalBtnText} numberOfLines={1}>
              {user.name ? String(user.name) : 'Portal'}
            </Text>
            {Boolean(user.role) && (
              <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#64748b' }}>
                • {String(user.role).toUpperCase()}
              </Text>
            )}
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <TouchableOpacity
              onPress={handleNavigateToUserPortal}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 7,
                backgroundColor: '#0e184e'
              }}
              activeOpacity={0.85}
            >
              <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>Dashboard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleLogout}
              style={[
                styles.logoutIconBtn,
                {
                  width: 'auto',
                  height: 'auto',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 7
                }
              ]}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
            >
              <Ionicons name="log-out-outline" size={14} color={PORTAL_COLORS.red} />
              <Text style={{ color: PORTAL_COLORS.red, fontSize: 11, fontWeight: '800' }}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 4-Column Accessible Mega Menu (Desktop) */}
      {!isMobile && megaMenuOpen && (
        <View style={[styles.megaMenuPanel, megaPanelAnimStyle]}>
          <View style={styles.megaMenuGrid}>
            {megaColumns.map((col) => (
              <View key={col.heading} style={styles.megaCol}>
                <Text style={styles.megaColHeading}>{col.heading}</Text>
                {col.items.map((item) => (
                  <TouchableOpacity
                    key={item.label}
                    onPress={item.onPress}
                    style={styles.megaItem}
                    activeOpacity={0.75}
                    accessibilityRole="link"
                  >
                    <Text style={styles.megaItemTitle}>{item.label}</Text>
                    <Text style={styles.megaItemDesc}>{item.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Mobile Navigation Drawer */}
      {isMobile && isNavOpen && (
        <View style={styles.mobileDrawer}>
          <View style={styles.mobileDrawerGrid}>
            {primaryNavLinks.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={item.onPress}
                  style={[
                    styles.mobileNavLink,
                    isActive && { backgroundColor: PORTAL_COLORS.yellowSoft, borderBottomColor: 'transparent' },
                  ]}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.mobileNavLinkText,
                      isActive && { color: PORTAL_COLORS.yellowDarkText, fontWeight: '700' },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              onPress={() => setMobileCfvdOpen((prev) => !prev)}
              style={[
                styles.mobileNavLink,
                { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                activeNav === 'cfvd' && { backgroundColor: PORTAL_COLORS.yellowSoft, borderBottomColor: 'transparent' },
              ]}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.mobileNavLinkText,
                  activeNav === 'cfvd' && { color: PORTAL_COLORS.yellowDarkText, fontWeight: '700' },
                ]}
              >
                CFVD
              </Text>
              <Ionicons
                name={mobileCfvdOpen ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={activeNav === 'cfvd' ? PORTAL_COLORS.yellowDarkText : PORTAL_COLORS.ink}
              />
            </TouchableOpacity>
            {mobileCfvdOpen && (
              <View style={{ paddingLeft: 12, gap: 4 }}>
                {CFVD_DROPDOWN_ITEMS.map((item) => {
                  const isItemSelected = pathname === item.route;
                  return (
                    <TouchableOpacity
                      key={item.route}
                      onPress={() => handleOpenCfvdPage(item.route)}
                      style={[
                        styles.mobileNavLink,
                        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
                        isItemSelected && { backgroundColor: PORTAL_COLORS.yellowSoft, borderRadius: 8, paddingHorizontal: 8 }
                      ]}
                      activeOpacity={0.75}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name={item.icon as any} size={14} color={isItemSelected ? PORTAL_COLORS.yellowDarkText : PORTAL_COLORS.grey} />
                        <Text style={[styles.mobileNavLinkText, { fontSize: 13 }, isItemSelected && { color: PORTAL_COLORS.yellowDarkText, fontWeight: '800' }]}>{item.label}</Text>
                      </View>
                      {isItemSelected && <Ionicons name="arrow-forward" size={14} color={PORTAL_COLORS.yellowDarkText} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            {user ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                <TouchableOpacity
                  onPress={() => {
                    setIsNavOpen(false);
                    handleNavigateToUserPortal();
                  }}
                  style={[styles.portalBtn, { flex: 1, alignItems: 'center' }]}
                  activeOpacity={0.85}
                >
                  <Text style={styles.portalBtnText} numberOfLines={1}>
                    {user.name ? `${String(user.name).split(' ')[0]} Portal` : 'Dashboard'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setIsNavOpen(false);
                    handleLogout();
                  }}
                  style={[styles.logoutIconBtn, { paddingHorizontal: 14, width: 'auto', flexDirection: 'row', gap: 6 }]}
                  activeOpacity={0.85}
                >
                  <Ionicons name="log-out-outline" size={16} color={PORTAL_COLORS.red} />
                  <Text style={{ color: PORTAL_COLORS.red, fontSize: 12.5, fontWeight: '700' }}>Logout</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => handleNavClick('login', () => navigate('Login'))}
                style={[styles.loginBtn, { alignSelf: 'flex-start', marginTop: 6 }]}
              >
                <Text style={styles.loginBtnText}>Portal Sign In</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      <GlobalSearchModal
        visible={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onSelectPlayer={(player: any) => {
          setSearchModalOpen(false);
          const pid = typeof player === 'string' ? player : player?.id || player?.player_id || player?._id;
          const pName = typeof player === 'object' ? (player?.name || player?.playerName || '') : '';
          if (pid) {
            router.push({
              pathname: '/player-detail/[playerId]',
              params: { playerId: String(pid), ...(pName ? { playerName: String(pName) } : {}) },
            } as any);
          }
        }}
        onSelectTeam={(team: any) => {
          setSearchModalOpen(false);
          const tid = typeof team === 'string' ? team : team?.id || team?.team_id || team?._id;
          const tName = typeof team === 'object' ? (team?.name || team?.team_name || '') : '';
          if (tid) {
            router.push({
              pathname: '/team-detail/[teamId]',
              params: { teamId: String(tid), ...(tName ? { teamName: String(tName) } : {}) },
            } as any);
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: PORTAL_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    zIndex: 200,
    width: '100%',
    ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as any) : {}),
  },
  headerCompact: {
    borderBottomWidth: 2,
    borderBottomColor: PORTAL_COLORS.yellow,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 4px 16px rgba(23, 23, 23, 0.06)' } as any)
      : { elevation: 4 }),
  },
  headerInner: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerInnerCompact: {
    paddingVertical: 8,
  },
  headerInnerMobile: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  brandLogo: {
    width: 42,
    height: 42,
  },
  brandLogoCompact: {
    width: 34,
    height: 34,
  },
  brandLogoMobile: {
    width: 36,
    height: 36,
  },
  brandTextBlock: {
    justifyContent: 'center',
    flexShrink: 1,
  },
  brandTitleMain: {
    fontFamily: PORTAL_FONTS.heading,
    color: PORTAL_COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  brandTitleSub: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.yellowDarkText,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navLink: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  navLinkActive: {
    backgroundColor: PORTAL_COLORS.yellowSoft,
  },
  navLinkText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    fontWeight: '600',
    color: PORTAL_COLORS.ink,
  },
  navLinkTextActive: {
    color: PORTAL_COLORS.yellowDarkText,
    fontWeight: '700',
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
    position: 'relative',
    zIndex: 1002,
    overflow: 'visible',
  },
  accountMenuWrapper: {
    position: 'relative',
    zIndex: 1003,
  },
  accountIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    borderWidth: 1.2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  accountDropdownMenu: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: 6,
    minWidth: 210,
    backgroundColor: '#040a1b',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    zIndex: 9999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 14,
    overflow: 'hidden',
  },
  accountDropdownHeader: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
    gap: 4,
  },
  accountDropdownName: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  accountDropdownRoleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#f5c43d',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  accountDropdownRoleText: {
    color: '#040a1b',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  accountDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  accountDropdownItemText: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700',
  },
  headerActionsMobile: {
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    backgroundColor: PORTAL_COLORS.pageBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtn: {
    backgroundColor: PORTAL_COLORS.yellow,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDA400',
  },
  loginBtnText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  userPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  portalBtn: {
    backgroundColor: PORTAL_COLORS.yellowSoft,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.yellow,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  portalBtnText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12.5,
    fontWeight: '700',
    color: PORTAL_COLORS.yellowDarkText,
  },
  logoutIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: PORTAL_COLORS.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    backgroundColor: PORTAL_COLORS.pageBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  megaMenuPanel: {
    width: '100%',
    backgroundColor: PORTAL_COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: PORTAL_COLORS.border,
    paddingVertical: 20,
    paddingHorizontal: 20,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 14px 32px rgba(23, 23, 23, 0.08)' } as any)
      : { elevation: 6 }),
  },
  megaMenuGrid: {
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 24,
  },
  megaCol: {
    flex: 1,
    gap: 8,
  },
  megaColHeading: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.yellowDarkText,
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    marginBottom: 4,
  },
  megaItem: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  megaItemTitle: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    fontWeight: '600',
    color: PORTAL_COLORS.ink,
  },
  megaItemDesc: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.grey,
    marginTop: 1,
  },
  mobileDrawer: {
    backgroundColor: PORTAL_COLORS.surface,
    borderTopWidth: 1,
    borderColor: PORTAL_COLORS.border,
    padding: 16,
  },
  mobileDrawerGrid: {
    gap: 4,
  },
  mobileNavLink: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.pageBg,
  },
  mobileNavLinkText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 14.5,
    fontWeight: '600',
    color: PORTAL_COLORS.ink,
  },
});

export default Header;
