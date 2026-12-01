/**
 * mobile_frontend/src/layouts/Header.tsx
 *
 * CFVD Public Portal Header:
 * - White / #FBFAF5 surface, #F5B800 yellow accent, #8A6400 dark yellow text, #171717 ink
 * - Compacts after 80px scroll with a 2px #F5B800 bottom line
 * - 4-column accessible Mega Menu (League, Match Centre, Player Portal, About)
 *   with 180ms fade + 8px slide, Esc / outside-click close, normal tab order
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppNavigation } from '../navigation/AppNavigator';
import { getCurrentUser, setCurrentUser, setAuthToken, logoutAndClearAllSessions } from '../services/api';
import { Ionicons } from '@expo/vector-icons';
import GlobalSearchModal from '../components/common/GlobalSearchModal';
import { PORTAL_COLORS, PORTAL_FONTS } from '../theme/portalTheme';
import { MOTION_EASE_CUBIC, useReducedMotion } from '../utils/motion';

const IMG_LOGO = require('../../assets/logo_transparent.png');

export interface HeaderProps {
  sessionUser?: any;
  onLogout?: () => void;
  onNavigateToUserPortal?: () => void;
  scrollToSection?: (secName: string) => void;
  onSelectCategory?: (category: any) => void;
  onScrollToTop?: () => void;
  isMobile?: boolean;
  isCompacted?: boolean;
  mobileNavOpen?: boolean;
  setMobileNavOpen?: (open: boolean) => void;
  activeNav?: string;
  onSelectNav?: (navId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  sessionUser: propSessionUser,
  onLogout: propOnLogout,
  onNavigateToUserPortal: propOnNavigateToUserPortal,
  scrollToSection: propScrollToSection,
  onScrollToTop: propOnScrollToTop,
  isMobile: propIsMobile,
  isCompacted = false,
  mobileNavOpen: propMobileNavOpen,
  setMobileNavOpen: propSetMobileNavOpen,
  activeNav: propActiveNav,
  onSelectNav: propOnSelectNav,
}) => {
  const { navigate } = useAppNavigation();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const topInset = Platform.OS === 'web'
    ? 0
    : Platform.OS === 'android'
      ? Math.max(insets.top, StatusBar.currentHeight || 0, 24)
      : Math.max(insets.top, 20);

  const [internalActiveNav, setInternalActiveNav] = useState<string>('home');
  const activeNav = propActiveNav !== undefined ? propActiveNav : internalActiveNav;
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [megaMenuOpen, setMegaMenuOpen] = useState<boolean>(false);
  const megaMenuRef = useRef<any>(null);
  const megaTriggerRef = useRef<any>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const [internalUser, setInternalUser] = useState<any>(() => getCurrentUser());
  const user = propSessionUser !== undefined ? propSessionUser : internalUser;

  const [internalMobileNavOpen, setInternalMobileNavOpen] = useState(false);
  const mobileNavOpen = propMobileNavOpen !== undefined ? propMobileNavOpen : internalMobileNavOpen;
  const setMobileNavOpen = propSetMobileNavOpen || setInternalMobileNavOpen;

  const [winWidth, setWinWidth] = useState(Dimensions.get('window').width);
  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }: { window: { width: number; height: number } }) => {
      setWinWidth(window.width);
    });
    return () => sub?.remove();
  }, []);

  const isMobile = propIsMobile !== undefined ? propIsMobile : winWidth < 960;
  const isSmallMobile = winWidth < 400;

  // Web CSS for underline hover & focus-visible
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
        height: 2px !important;
        background-color: #F5B800 !important;
        transform: scaleX(0) !important;
        transform-origin: left !important;
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1) !important;
        pointer-events: none !important;
      }
      .cfvd-nav-link:hover .cfvd-nav-underline,
      .cfvd-nav-link.cfvd-nav-active .cfvd-nav-underline {
        transform: scaleX(1) !important;
      }
      .cfvd-nav-link:hover .cfvd-nav-text,
      .cfvd-nav-link.cfvd-nav-active .cfvd-nav-text {
        color: #171717 !important;
      }
    `;
    document.head.appendChild(style);
  }, []);

  // Mega menu: close on Escape or outside click (normal tab order, no focus trap)
  useEffect(() => {
    if (Platform.OS !== 'web' || !megaMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMegaMenuOpen(false);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      const menuEl = megaMenuRef.current?._nativeTag || megaMenuRef.current;
      const triggerEl = megaTriggerRef.current?._nativeTag || megaTriggerRef.current;
      if (
        menuEl instanceof Node &&
        !menuEl.contains(target) &&
        (!(triggerEl instanceof Node) || !triggerEl.contains(target))
      ) {
        setMegaMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [megaMenuOpen]);

  const handleNavClick = (navId: string, action: () => void) => {
    setInternalActiveNav(navId);
    if (propOnSelectNav) propOnSelectNav(navId);
    setMegaMenuOpen(false);
    action();
  };

  const handleScrollToTop = () => {
    if (propOnScrollToTop) {
      propOnScrollToTop();
    } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  };

  const handleScrollToSection = (secName: string) => {
    if (propScrollToSection) {
      propScrollToSection(secName);
    } else {
      navigate('Home', { scrollTo: secName });
    }
  };

  const handleLogout = async () => {
    if (propOnLogout) {
      propOnLogout();
      return;
    }
    try {
      await logoutAndClearAllSessions();
    } catch (_e) {}
    setAuthToken(null);
    setCurrentUser(null);
    setInternalUser(null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  const handleNavigateToUserPortal = () => {
    if (propOnNavigateToUserPortal) {
      propOnNavigateToUserPortal();
      return;
    }
    if (!user) return;
    const role = (user.role || '').toUpperCase();
    const isSuperAdmin = Boolean(user.is_super_admin || role === 'SUPER_ADMIN');
    if (isSuperAdmin) {
      navigate('SuperAdmin');
    } else if (role === 'ADMIN') {
      navigate('Admin');
    } else if (role === 'SCORER') {
      navigate('Scorer', { user });
    } else if (role === 'UMPIRE') {
      navigate('Umpire', { user });
    } else if (role === 'PLAYER') {
      navigate('Player', { user, playerName: user.name });
    } else if (role === 'COACH' || role === 'TEAM') {
      navigate('Team', { user, teamName: user.teamName });
    } else {
      navigate('Login');
    }
  };

  const megaColumns = [
    {
      title: 'League',
      links: [
        { label: 'Active Tournaments', action: () => handleScrollToSection('tournaments') },
        { label: 'Championship Tree', action: () => handleScrollToSection('tournaments') },
        { label: 'Points & Standings', action: () => handleScrollToSection('pointsTable') },
        { label: 'Team Registration', action: () => navigate('Registration') },
      ],
    },
    {
      title: 'Match Centre',
      links: [
        { label: 'Live & Next Matches', action: () => handleScrollToSection('matchCentre') },
        { label: 'Season Records', action: () => handleScrollToSection('stats') },
        { label: 'District Grounds', action: () => handleScrollToSection('grounds') },
        { label: 'Search Players & Teams', action: () => setSearchModalOpen(true) },
      ],
    },
    {
      title: 'Player Portal',
      links: [
        { label: 'Player Registration', action: () => navigate('Registration') },
        { label: 'Player & Official Login', action: () => navigate('Login') },
        { label: 'Cricket Academy', action: () => handleScrollToSection('academy') },
        { label: 'Scorer & Umpire Desk', action: () => navigate('Login') },
      ],
    },
    {
      title: 'About',
      links: [
        { label: 'Executive Committee', action: () => handleScrollToSection('committee') },
        { label: 'Facilities & Grounds', action: () => handleScrollToSection('grounds') },
        { label: 'Governance & Charter', action: () => handleScrollToSection('committee') },
        { label: 'Contact Association', action: () => handleScrollToSection('contact') },
      ],
    },
  ];

  const primaryNavItems = [
    { id: 'home', label: 'Home', action: handleScrollToTop },
    { id: 'matchCentre', label: 'Match Centre', action: () => handleScrollToSection('matchCentre') },
    { id: 'tournaments', label: 'Tournaments', action: () => handleScrollToSection('tournaments') },
    { id: 'pointsTable', label: 'Standings', action: () => handleScrollToSection('pointsTable') },
    { id: 'stats', label: 'Records', action: () => handleScrollToSection('stats') },
  ];

  return (
    <View
      style={[
        styles.header,
        isCompacted && styles.headerCompacted,
        { paddingTop: topInset },
      ]}
    >
      <View
        style={[
          styles.headerInner,
          isCompacted && styles.headerInnerCompacted,
          isMobile && styles.headerInnerMobile,
        ]}
      >
        {/* Brand Block (Temple Emblem + CFVD Wording) */}
        <TouchableOpacity
          style={[styles.brandBlock, isMobile && styles.brandBlockMobile]}
          onPress={handleScrollToTop}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Cricket Federation of Virudhunagar District Home"
        >
          <Image
            source={IMG_LOGO}
            style={[
              styles.brandLogo,
              isCompacted && styles.brandLogoCompacted,
              isMobile && styles.brandLogoMobile,
            ]}
            resizeMode="contain"
          />
          <View style={[styles.brandTextBlock, isMobile && styles.brandTextBlockMobile]}>
            <Text
              style={[styles.brandTitleMain, isMobile && styles.brandTitleMainMobile]}
              numberOfLines={1}
            >
              {isSmallMobile ? 'CRICKET ASSOC.' : 'CRICKET FEDERATION'}
            </Text>
            {!isSmallMobile && (
              <Text style={[styles.brandTitleSub, isMobile && styles.brandTitleSubMobile]} numberOfLines={1}>
                OF VIRUDHUNAGAR DISTRICT
              </Text>
            )}
          </View>
        </TouchableOpacity>

        {/* Desktop Navigation Links */}
        {!isMobile && (
          <View style={styles.desktopNav}>
            {primaryNavItems.map((item) => {
              const isActive = activeNav === item.id || hoveredNav === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.navUnderlineItem}
                  onPress={() => handleNavClick(item.id, item.action)}
                  onMouseEnter={() => setHoveredNav(item.id)}
                  onMouseLeave={() => setHoveredNav(null)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  {...({ className: `cfvd-nav-link ${activeNav === item.id ? 'cfvd-nav-active' : ''}` } as any)}
                >
                  <Text
                    style={[
                      styles.navUnderlineText,
                      isActive && styles.navUnderlineTextActive,
                    ]}
                    {...({ className: 'cfvd-nav-text' } as any)}
                  >
                    {item.label}
                  </Text>
                  <View
                    style={[
                      styles.navUnderlineBar,
                      isActive && styles.navUnderlineBarActive,
                    ]}
                    {...({ className: 'cfvd-nav-underline' } as any)}
                  />
                </TouchableOpacity>
              );
            })}

            {/* Mega Menu Trigger */}
            <TouchableOpacity
              ref={megaTriggerRef}
              style={styles.navUnderlineItem}
              onPress={() => setMegaMenuOpen((prev) => !prev)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Open portal directory menu"
              {...(Platform.OS === 'web'
                ? ({ 'aria-expanded': megaMenuOpen, 'aria-haspopup': 'true' } as any)
                : {})}
            >
              <Text
                style={[
                  styles.navUnderlineText,
                  megaMenuOpen && styles.navUnderlineTextActive,
                ]}
              >
                Directory
              </Text>
              <Ionicons
                name={megaMenuOpen ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={megaMenuOpen ? PORTAL_COLORS.accentDarkText : PORTAL_COLORS.grey}
                style={{ marginLeft: 4 }}
              />
            </TouchableOpacity>
          </View>
        )}

        {/* Header Action Buttons */}
        <View style={[styles.headerActions, isMobile && styles.headerActionsMobile]}>
          <TouchableOpacity
            style={[styles.headerSearchBtn, isMobile && styles.headerSearchBtnMobile]}
            onPress={() => setSearchModalOpen(true)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Search teams and players"
          >
            <Ionicons name="search" size={isMobile ? 18 : 15} color={PORTAL_COLORS.ink} />
            {!isMobile && <Text style={styles.headerSearchBtnText}>Search</Text>}
          </TouchableOpacity>

          {user ? (
            <>
              <TouchableOpacity
                style={[styles.headerUserPill, isMobile && styles.headerUserPillMobile]}
                onPress={handleNavigateToUserPortal}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Go to user portal"
              >
                <Ionicons name="person-circle-outline" size={isMobile ? 20 : 16} color={PORTAL_COLORS.accentDarkText} />
                {!isMobile && (
                  <>
                    <Text style={styles.headerUserNameText} numberOfLines={1}>
                      {user.name || user.email || 'User'}
                    </Text>
                    <View style={styles.headerUserRoleBadge}>
                      <Text style={styles.headerUserRoleBadgeText}>
                        {(user.role || 'USER').toUpperCase()}
                      </Text>
                    </View>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.headerLogoutBtn, isMobile && styles.headerLogoutBtnMobile]}
                onPress={handleLogout}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Logout"
              >
                <Ionicons name="log-out-outline" size={isMobile ? 18 : 14} color={PORTAL_COLORS.red} />
                {!isMobile && <Text style={styles.headerLogoutBtnText}>Logout</Text>}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={[styles.headerLoginBtn, isMobile && styles.headerLoginBtnMobile]}
              onPress={() => navigate('Login')}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Login to portal"
            >
              <Ionicons name="log-in-outline" size={15} color={PORTAL_COLORS.ink} />
              {!isSmallMobile && (
                <Text style={[styles.headerLoginBtnText, isMobile && { fontSize: 12 }]}>Login</Text>
              )}
            </TouchableOpacity>
          )}

          {isMobile && (
            <TouchableOpacity
              style={styles.hamburgerBtn}
              onPress={() => setMobileNavOpen(!mobileNavOpen)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              <Ionicons
                name={mobileNavOpen ? 'close' : 'menu'}
                size={22}
                color={PORTAL_COLORS.ink}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Desktop 4-Column Mega Menu */}
      {!isMobile && megaMenuOpen && (
        <View
          ref={megaMenuRef}
          style={[
            styles.megaMenuPanel,
            Platform.OS === 'web' && ({
              animation: reducedMotion ? 'none' : `cfvdMegaIn 180ms ${MOTION_EASE_CUBIC} forwards`,
            } as any),
          ]}
        >
          <View style={styles.megaMenuGrid}>
            {megaColumns.map((col) => (
              <View key={col.title} style={styles.megaMenuCol}>
                <Text style={styles.megaMenuColTitle}>{col.title}</Text>
                {col.links.map((lnk) => (
                  <TouchableOpacity
                    key={lnk.label}
                    style={styles.megaMenuLink}
                    onPress={() => {
                      setMegaMenuOpen(false);
                      lnk.action();
                    }}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                  >
                    <Text style={styles.megaMenuLinkText}>{lnk.label}</Text>
                    <Ionicons name="arrow-forward" size={12} color={PORTAL_COLORS.accentDarkText} />
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Mobile Drawer */}
      {isMobile && mobileNavOpen && (
        <View style={styles.mobileNavDrawer}>
          {user && (
            <View style={styles.mobileUserCard}>
              <Text style={styles.mobileUserCardGreeting}>
                Signed in as <Text style={{ fontWeight: '700', color: PORTAL_COLORS.ink }}>{user.name || user.email}</Text>
              </Text>
              <Text style={styles.mobileUserCardRole}>
                Role: {(user.role || 'USER').toUpperCase()}
              </Text>
              <View style={styles.mobileUserActionsRow}>
                <TouchableOpacity
                  style={styles.mobilePortalBtn}
                  onPress={() => {
                    setMobileNavOpen(false);
                    handleNavigateToUserPortal();
                  }}
                >
                  <Text style={styles.mobilePortalBtnText}>Open Portal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.mobileLogoutBtn}
                  onPress={() => {
                    setMobileNavOpen(false);
                    handleLogout();
                  }}
                >
                  <Text style={styles.mobileLogoutBtnText}>Logout</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {[
            { id: 'home', label: 'Home', action: handleScrollToTop },
            { id: 'matchCentre', label: 'Match Centre', action: () => handleScrollToSection('matchCentre') },
            { id: 'tournaments', label: 'Tournaments', action: () => handleScrollToSection('tournaments') },
            { id: 'pointsTable', label: 'Points Table', action: () => handleScrollToSection('pointsTable') },
            { id: 'stats', label: 'Season Records', action: () => handleScrollToSection('stats') },
            { id: 'academy', label: 'Cricket Academy', action: () => handleScrollToSection('academy') },
            { id: 'grounds', label: 'District Grounds', action: () => handleScrollToSection('grounds') },
            { id: 'committee', label: 'Committee', action: () => handleScrollToSection('committee') },
            { id: 'register', label: 'Register Team / Player', action: () => navigate('Registration') },
          ].map((nav) => (
            <TouchableOpacity
              key={nav.id}
              style={styles.mobileNavItem}
              onPress={() => {
                setMobileNavOpen(false);
                handleNavClick(nav.id, nav.action);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.mobileNavText}>{nav.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={PORTAL_COLORS.grey} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <GlobalSearchModal
        visible={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onSelectTeam={(team) => {
          navigate('TeamDetail', { teamId: team.id, teamName: team.name });
        }}
        onSelectPlayer={(player) => {
          navigate('PlayerDetail', { playerId: player.id, playerName: player.name });
        }}
      />
    </View>
  );
};

export default Header;

const styles = StyleSheet.create({
  header: {
    backgroundColor: PORTAL_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    zIndex: 100,
    ...(Platform.OS === 'web'
      ? ({
          position: 'sticky',
          top: 0,
          transition: `padding ${'180ms'} ${MOTION_EASE_CUBIC}, border-color 180ms ease`,
        } as any)
      : {}),
  },
  headerCompacted: {
    borderBottomWidth: 2,
    borderBottomColor: PORTAL_COLORS.accent,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 4px 16px rgba(23, 23, 23, 0.06)',
        } as any)
      : {}),
  },
  headerInner: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? 24 : 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerInnerCompacted: {
    paddingVertical: 7,
  },
  headerInnerMobile: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  brandBlockMobile: {
    flexShrink: 1,
    flex: 1,
    minWidth: 0,
  },
  brandLogo: {
    width: 44,
    height: 44,
    marginRight: 10,
  },
  brandLogoCompacted: {
    width: 34,
    height: 34,
  },
  brandLogoMobile: {
    width: 34,
    height: 34,
    marginRight: 8,
  },
  brandTextBlock: {
    justifyContent: 'center',
  },
  brandTextBlockMobile: {
    flexShrink: 1,
    minWidth: 0,
  },
  brandTitleMain: {
    fontFamily: PORTAL_FONTS.heading,
    color: PORTAL_COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  brandTitleMainMobile: {
    fontSize: 12,
    letterSpacing: 0.2,
  },
  brandTitleSub: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.accentDarkText,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  brandTitleSubMobile: {
    fontSize: 8.5,
    letterSpacing: 0.2,
  },
  desktopNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    gap: 4,
  },
  navUnderlineItem: {
    height: 40,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  navUnderlineBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: PORTAL_COLORS.accent,
    transform: [{ scaleX: 0 }],
  },
  navUnderlineBarActive: {
    transform: [{ scaleX: 1 }],
  },
  navUnderlineText: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.grey,
    fontSize: 13.5,
    fontWeight: '600',
  },
  navUnderlineTextActive: {
    color: PORTAL_COLORS.ink,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  headerActionsMobile: {
    gap: 6,
  },
  headerSearchBtn: {
    backgroundColor: PORTAL_COLORS.pageBg,
    borderColor: PORTAL_COLORS.border,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  headerSearchBtnMobile: {
    paddingHorizontal: 8,
    minHeight: 40,
    minWidth: 40,
  },
  headerSearchBtnText: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  headerLoginBtn: {
    backgroundColor: PORTAL_COLORS.accent,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  headerLoginBtnMobile: {
    paddingHorizontal: 10,
    minHeight: 40,
  },
  headerLoginBtnText: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  headerUserPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PORTAL_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 10,
    maxWidth: 200,
  },
  headerUserPillMobile: {
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  headerUserNameText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12.5,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    flexShrink: 1,
  },
  headerUserRoleBadge: {
    backgroundColor: PORTAL_COLORS.accent,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  headerUserRoleBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  headerLogoutBtn: {
    backgroundColor: PORTAL_COLORS.redSoft,
    borderColor: '#F3D2D2',
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  headerLogoutBtnMobile: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 8,
  },
  headerLogoutBtnText: {
    color: PORTAL_COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  megaMenuPanel: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    backgroundColor: PORTAL_COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: PORTAL_COLORS.border,
    paddingVertical: 20,
    paddingHorizontal: 24,
    zIndex: 120,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 14px 32px rgba(23, 23, 23, 0.08)',
        } as any)
      : {}),
  },
  megaMenuGrid: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 24,
  },
  megaMenuCol: {
    flex: 1,
    gap: 8,
  },
  megaMenuColTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  megaMenuLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: PORTAL_COLORS.pageBg,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
  },
  megaMenuLinkText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    fontWeight: '600',
    color: PORTAL_COLORS.ink,
  },
  hamburgerBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: PORTAL_COLORS.pageBg,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileNavDrawer: {
    backgroundColor: PORTAL_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: PORTAL_COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 9999,
  },
  mobileUserCard: {
    backgroundColor: PORTAL_COLORS.pageBg,
    borderColor: PORTAL_COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  mobileUserCardGreeting: {
    color: PORTAL_COLORS.grey,
    fontSize: 13,
    marginBottom: 4,
  },
  mobileUserCardRole: {
    color: PORTAL_COLORS.accentDarkText,
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 10,
  },
  mobileUserActionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  mobilePortalBtn: {
    backgroundColor: PORTAL_COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center',
  },
  mobilePortalBtnText: {
    color: PORTAL_COLORS.ink,
    fontSize: 12.5,
    fontWeight: '700',
  },
  mobileLogoutBtn: {
    borderWidth: 1,
    borderColor: '#F3D2D2',
    backgroundColor: PORTAL_COLORS.redSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  mobileLogoutBtnText: {
    color: PORTAL_COLORS.red,
    fontSize: 12.5,
    fontWeight: '700',
  },
  mobileNavItem: {
    minHeight: 44,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileNavText: {
    fontFamily: PORTAL_FONTS.body,
    color: PORTAL_COLORS.ink,
    fontSize: 14,
    fontWeight: '600',
  },
});
