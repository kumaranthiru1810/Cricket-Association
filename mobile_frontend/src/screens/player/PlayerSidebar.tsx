/**
 * src/screens/player/PlayerSidebar.tsx
 *
 * Dedicated Sidebar Navigation component for the Player Portal.
 * Supports:
 * - Desktop collapsible sidebar — WHITE background, golden active/hover accents
 * - Mobile drawer overlay with backdrop, header, and close action
 * - Player profile header (avatar initial, player name, role, jersey number, Cricket Association badge)
 * - Navigation links with vector SVG icons & live badges (Squad, Matches, Notices)
 * - Logout button with red accent & confirmation trigger
 * - Desktop sidebar collapse/expand toggle
 */

import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  TouchableOpacity,
  useWindowDimensions,
  Platform
} from 'react-native';
import { OVERVIEW_COLORS, OVERVIEW_FONTS } from '../../components/player/overview/overviewTheme';
import {
  DashboardIcon,
  PlayersIcon,
  UsersIcon,
  CricketBatIcon,
  StatisticsIcon,
  BellIcon,
  AwardIcon,
  LogoutIcon,
  CloseIcon,
  ChevronLeftIcon,
  ChevronRightIcon
} from '../../admin/components/Icons';

export type PlayerTabType =
  | 'overview'
  | 'profile'
  | 'team'
  | 'matches'
  | 'statistics'
  | 'achievements'
  | 'notifications';

export type TabType = PlayerTabType;

export interface PlayerNavItem {
  key: PlayerTabType;
  label: string;
  icon: (color: string) => React.ReactNode;
  badge?: number;
  badgeType?: 'blue' | 'orange' | 'gold' | 'red';
}

export interface PlayerSidebarProps {
  activeTab: PlayerTabType;
  onSelectTab: (tab: PlayerTabType) => void;
  playerName?: string;
  playerRole?: string;
  playerPhoto?: string | null;
  jerseyNumber?: string | number;
  squadCount?: number;
  matchesCount?: number;
  achievementsCount?: number;
  notificationsCount?: number;
  isDesktop?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  onLogout?: () => void;
}

export const getPlayerNavItems = (badges?: {
  squadCount?: number;
  matchesCount?: number;
  achievementsCount?: number;
  notificationsCount?: number;
}): PlayerNavItem[] => [
  {
    key: 'overview',
    label: 'Overview',
    icon: (c) => <DashboardIcon size={18} color={c} />
  },
  {
    key: 'profile',
    label: 'My Profile',
    icon: (c) => <PlayersIcon size={18} color={c} />
  },
  {
    key: 'team',
    label: 'My Squad',
    icon: (c) => <UsersIcon size={18} color={c} />,
    badge: badges?.squadCount,
    badgeType: 'blue'
  },
  {
    key: 'matches',
    label: 'Matches',
    icon: (c) => <CricketBatIcon size={18} color={c} />,
    badge: badges?.matchesCount,
    badgeType: 'orange'
  },
  {
    key: 'statistics',
    label: 'Statistics',
    icon: (c) => <StatisticsIcon size={18} color={c} />
  },
  {
    key: 'achievements',
    label: 'Achievements',
    icon: (c) => <AwardIcon size={18} color={c} />,
    badge: badges?.achievementsCount,
    badgeType: 'gold'
  },
  {
    key: 'notifications',
    label: 'Inbox / Notices',
    icon: (c) => <BellIcon size={18} color={c} />,
    badge: badges?.notificationsCount,
    badgeType: 'red'
  }
];

export const PlayerSidebar: React.FC<PlayerSidebarProps> = ({
  activeTab,
  onSelectTab,
  playerName = '',
  playerRole = '',
  playerPhoto,
  jerseyNumber = '',
  squadCount = 0,
  matchesCount = 0,
  achievementsCount = 0,
  notificationsCount = 0,
  isDesktop: propIsDesktop,
  isCollapsed = false,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
  onLogout
}) => {
  const { width } = useWindowDimensions();
  const isDesktop = propIsDesktop ?? width >= 768;

  // Inject hover CSS for web — golden hover on nav items
  React.useEffect(() => {
    if (Platform.OS !== 'web') return;
    const styleId = 'player-sidebar-hover-css';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      /* Player Sidebar — Overview theme hover for nav items */
      .player-sidebar-nav-item:hover {
        background-color: #FFF6D6 !important;
        border-color: #E9E4D2 !important;
        transition: background-color 0.18s ease, border-color 0.18s ease;
      }
      .player-sidebar-nav-item {
        transition: background-color 0.18s ease, border-color 0.18s ease;
      }
    `;
    document.head.appendChild(style);
    return () => { style.remove(); };
  }, []);

  // Build nav items with dynamic badges
  const navItems = getPlayerNavItems({
    squadCount,
    matchesCount,
    achievementsCount,
    notificationsCount
  });

  const sidebarContent = (
    <View style={[styles.sidebarContainer, isCollapsed && styles.sidebarCollapsed]}>
      {/* Top Section */}
      <View style={styles.sidebarTopSection}>
        {/* 1. Player Profile Header Card */}
        <View style={[styles.sidebarPlayerCard, isCollapsed && styles.sidebarPlayerCardCollapsed]}>
          <View style={styles.playerAvatarCircle}>
            {playerPhoto ? (
              <Image
                source={{ uri: playerPhoto }}
                style={{ width: 44, height: 44, borderRadius: 4 }}
                resizeMode="cover"
              />
            ) : (
              <Text style={styles.playerAvatarText}>
                {playerName ? playerName.charAt(0).toUpperCase() : 'P'}
              </Text>
            )}
          </View>
          {!isCollapsed && (
            <View style={styles.sidebarPlayerInfo}>
              <Text style={styles.sidebarPlayerName} numberOfLines={1}>
                {playerName}
              </Text>
              <Text style={styles.sidebarPlayerRole} numberOfLines={1}>
                Cricket Association • {playerRole || 'Player'}{jerseyNumber ? ` • #${jerseyNumber}` : ''}
              </Text>
            </View>
          )}
        </View>

        {/* 2. Navigation Section Title */}
        {!isCollapsed && (
          <Text style={styles.sidebarSectionTitle}>NAVIGATION</Text>
        )}

        {/* 3. Navigation Items List (Fixed non-scrolling) */}
        <View style={styles.sidebarNavList}>
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.sidebarNavItem,
                  isActive && styles.sidebarNavItemActive,
                  isCollapsed && styles.sidebarNavItemCollapsed
                ]}
                onPress={() => {
                  onSelectTab(item.key);
                  if (!isDesktop && onCloseMobile) {
                    onCloseMobile();
                  }
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                {...(Platform.OS === 'web' && !isActive
                  ? ({ className: 'player-sidebar-nav-item' } as any)
                  : {})}
              >
                <View style={styles.sidebarNavLeftGroup}>
                  <View style={[styles.sidebarIconBox, isCollapsed && { marginRight: 0 }]}>
                    {item.icon(isActive ? OVERVIEW_COLORS.ink : OVERVIEW_COLORS.grey)}
                  </View>
                  {!isCollapsed && (
                    <Text style={[styles.sidebarNavLabel, isActive && styles.sidebarNavLabelActive]}>
                      {item.label}
                    </Text>
                  )}
                </View>

                {!isCollapsed && item.badge !== undefined && (
                  <View
                    style={[
                      styles.tabBadgeBase,
                      item.badgeType === 'blue' && styles.tabBadgeBlue,
                      item.badgeType === 'orange' && styles.tabBadgeOrange,
                      item.badgeType === 'gold' && styles.tabBadgeGold,
                      item.badgeType === 'red' && { backgroundColor: '#fee2e2' },
                      isActive && styles.tabBadgeActive
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabBadgeTextBase,
                        item.badgeType === 'blue' && styles.tabBadgeBlueText,
                        item.badgeType === 'orange' && styles.tabBadgeOrangeText,
                        item.badgeType === 'gold' && styles.tabBadgeGoldText,
                        item.badgeType === 'red' && { color: '#dc2626' },
                        isActive && styles.tabBadgeActiveText
                      ]}
                    >
                      {item.badge}
                    </Text>
                  </View>
                )}

                {isCollapsed && item.badge !== undefined && item.badge > 0 && (
                  <View style={styles.collapsedBadgeDot} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 4. Sidebar Footer with Logout & Collapse Toggle */}
      <View style={[styles.sidebarFooter, isCollapsed && styles.sidebarFooterCollapsed]}>
        {/* Logout Button */}
        <TouchableOpacity
          style={[styles.sidebarLogoutBtn, isCollapsed && styles.sidebarLogoutBtnCollapsed]}
          onPress={() => {
            if (!isDesktop && onCloseMobile) onCloseMobile();
            if (onLogout) onLogout();
          }}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Logout"
        >
          <LogoutIcon size={16} color={OVERVIEW_COLORS.red} style={!isCollapsed ? { marginRight: 8 } : undefined} />
          {!isCollapsed && (
            <Text style={styles.sidebarLogoutBtnText}>Logout</Text>
          )}
        </TouchableOpacity>

        {/* Collapse / Expand Toggle Button for Desktop */}
        {isDesktop && onToggleCollapse && (
          <TouchableOpacity
            style={styles.sidebarCollapseToggleBtn}
            onPress={onToggleCollapse}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {isCollapsed ? (
                <ChevronRightIcon size={14} color={OVERVIEW_COLORS.grey} />
              ) : (
                <>
                  <ChevronLeftIcon size={14} color={OVERVIEW_COLORS.grey} />
                  <Text style={styles.sidebarCollapseToggleText}>Collapse Sidebar</Text>
                </>
              )}
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  // Mobile Drawer Overlay
  if (!isDesktop) {
    if (!isMobileOpen) return null;

    return (
      <View style={styles.mobileDrawerOverlay}>
        <TouchableOpacity
          style={styles.mobileDrawerBackdrop}
          activeOpacity={1}
          onPress={onCloseMobile}
        />
        <View style={styles.mobileDrawerContainer}>
          <View style={styles.mobileDrawerHeader}>
            <Text style={styles.mobileDrawerHeaderTitle}>Player Portal Menu</Text>
            <TouchableOpacity
              onPress={onCloseMobile}
              style={styles.mobileDrawerCloseBtn}
              accessibilityLabel="Close Menu"
            >
              <CloseIcon size={18} color={OVERVIEW_COLORS.ink} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1, minHeight: 0 }}>
            {sidebarContent}
          </View>
        </View>
      </View>
    );
  }

  // Desktop Left Sidebar
  return sidebarContent;
};

const styles = StyleSheet.create({
  // 1. SIDEBAR CONTAINER — WHITE background, #E9E4D2 border
  sidebarContainer: {
    width: 250,
    alignSelf: 'stretch',
    backgroundColor: OVERVIEW_COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: OVERVIEW_COLORS.border,
    flexDirection: 'column',
    justifyContent: 'space-between',
    zIndex: 40,
    flexShrink: 0,
    minHeight: 0,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? { height: '100%' as any, overflowY: 'hidden' as any } : {})
  },
  sidebarTopSection: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    overflow: 'hidden'
  },
  sidebarCollapsed: {
    width: 76
  },
  // Player profile card — #FBFAF5 surface, #E9E4D2 border
  sidebarPlayerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: OVERVIEW_COLORS.pageBg,
    borderBottomWidth: 1,
    borderBottomColor: OVERVIEW_COLORS.border,
    gap: 12,
    flexShrink: 0
  },
  sidebarPlayerCardCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 14
  },
  playerAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 6,
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden'
  },
  playerAvatarText: {
    color: OVERVIEW_COLORS.accentDarkText,
    fontSize: 18,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.heading
  },
  sidebarPlayerInfo: {
    flex: 1
  },
  sidebarPlayerName: {
    color: OVERVIEW_COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.heading,
    letterSpacing: 0.2
  },
  sidebarPlayerRole: {
    color: OVERVIEW_COLORS.grey,
    fontSize: 11,
    fontWeight: '500',
    fontFamily: OVERVIEW_FONTS.body,
    marginTop: 1
  },
  playerDistrictBadge: {
    alignSelf: 'flex-start',
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  playerDistrictBadgeText: {
    color: OVERVIEW_COLORS.accentDarkText,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.6
  },
  sidebarSectionTitle: {
    color: OVERVIEW_COLORS.grey,
    fontSize: 10,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.body,
    letterSpacing: 1.2,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6
  },
  sidebarNavList: {
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  // Inactive nav item — transparent, #5B5B5B text
  sidebarNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginVertical: 3,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {})
  },
  // Active nav item — #FFF6D6 background + 3px #F5B800 left bar
  sidebarNavItemActive: {
    backgroundColor: '#FFF6D6',
    borderColor: OVERVIEW_COLORS.border,
    borderLeftWidth: 3,
    borderLeftColor: OVERVIEW_COLORS.accent
  },
  sidebarNavItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
    paddingVertical: 12
  },
  sidebarNavLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  sidebarIconBox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10
  },
  sidebarNavLabel: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: OVERVIEW_FONTS.body,
    color: OVERVIEW_COLORS.grey
  },
  sidebarNavLabelActive: {
    color: OVERVIEW_COLORS.ink,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.body
  },
  tabBadgeBase: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgeTextBase: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  tabBadgeBlue: {
    backgroundColor: OVERVIEW_COLORS.pageBg,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  tabBadgeBlueText: {
    color: OVERVIEW_COLORS.grey
  },
  tabBadgeOrange: {
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  tabBadgeOrangeText: {
    color: OVERVIEW_COLORS.accentDarkText
  },
  tabBadgeGold: {
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  tabBadgeGoldText: {
    color: OVERVIEW_COLORS.accentDarkText
  },
  tabBadgeActive: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  tabBadgeActiveText: {
    color: OVERVIEW_COLORS.ink
  },
  collapsedBadgeDot: {
    position: 'absolute',
    top: 6,
    right: 14,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: OVERVIEW_COLORS.accent
  },

  // Sidebar Footer — #FBFAF5 with #E9E4D2 border
  sidebarFooter: {
    borderTopWidth: 1,
    borderTopColor: OVERVIEW_COLORS.border,
    padding: 12,
    backgroundColor: OVERVIEW_COLORS.pageBg,
    gap: 8,
    flexShrink: 0
  },
  sidebarFooterCollapsed: {
    paddingHorizontal: 8,
    alignItems: 'center'
  },
  sidebarLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: OVERVIEW_COLORS.surface
  },
  sidebarLogoutBtnCollapsed: {
    paddingHorizontal: 0,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignSelf: 'center'
  },
  sidebarLogoutBtnText: {
    color: OVERVIEW_COLORS.red,
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.body
  },
  sidebarCollapseToggleBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sidebarCollapseToggleText: {
    color: OVERVIEW_COLORS.grey,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: OVERVIEW_FONTS.body
  },

  // Mobile Drawer Specific Styles (white/cream, no navy)
  mobileDrawerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    flexDirection: 'row'
  },
  mobileDrawerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(23, 23, 23, 0.35)'
  },
  mobileDrawerContainer: {
    width: 270,
    maxWidth: '85%',
    height: '100%',
    backgroundColor: OVERVIEW_COLORS.surface,
    flexDirection: 'column',
    zIndex: 1000,
    borderRightWidth: 1,
    borderRightColor: OVERVIEW_COLORS.border,
    minHeight: 0,
    overflow: 'hidden'
  },
  mobileDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: OVERVIEW_COLORS.pageBg,
    borderBottomWidth: 1,
    borderBottomColor: OVERVIEW_COLORS.border,
    flexShrink: 0
  },
  mobileDrawerHeaderTitle: {
    color: OVERVIEW_COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.heading,
    letterSpacing: 0.3
  },
  mobileDrawerCloseBtn: {
    padding: 6
  }
});

export default PlayerSidebar;