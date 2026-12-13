import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { View, StyleSheet, Platform, Alert } from 'react-native';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { getCurrentUser, getAuthToken } from '../services/api';
import ErrorBoundary from '../components/common/ErrorBoundary';

export type AppScreenName =
  | 'Home'
  | 'Login'
  | 'AdminLogin'
  | 'Registration'
  | 'Scorecard'
  | 'Scorer'
  | 'Umpire'
  | 'Admin'
  | 'SuperAdmin'
  | 'Player'
  | 'Coach'
  | 'Team'
  | 'TeamDetail'
  | 'PlayerDetail'
  | 'Content';

export interface ScreenAccessResult {
  allowed: boolean;
  reason?: 'UNAUTHENTICATED' | 'ROLE_MISMATCH';
  message?: string;
  loginRole?: 'PLAYER' | 'TEAM' | 'SCORER' | 'ADMIN' | 'UMPIRE';
  portalName?: string;
}

export function getUserDashboardScreen(user: any): AppScreenName {
  if (!user) return 'Home';
  const role = (user.role || '').toUpperCase();
  if (user.is_super_admin || role === 'SUPER_ADMIN') return 'SuperAdmin';
  if (role === 'ADMIN') return 'Admin';
  if (role === 'SCORER') return 'Scorer';
  if (role === 'UMPIRE') return 'Umpire';
  if (role === 'PLAYER') return 'Player';
  if (role === 'COACH' || role === 'TEAM') return 'Team';
  return 'Home';
}

export function checkScreenAccess(
  screenName: AppScreenName,
  user: any
): ScreenAccessResult {
  const normScreen: AppScreenName = screenName === 'Coach' ? 'Team' : screenName;

  const protectionMap: Record<
    string,
    { roles: string[]; portalName: string; loginRole: 'PLAYER' | 'TEAM' | 'SCORER' | 'ADMIN' | 'UMPIRE' }
  > = {
    Player: {
      roles: ['PLAYER', 'ADMIN', 'SUPER_ADMIN'],
      portalName: 'Player Portal',
      loginRole: 'PLAYER'
    },
    Scorer: {
      roles: ['SCORER', 'ADMIN', 'SUPER_ADMIN', 'UMPIRE'],
      portalName: 'Official Match Console',
      loginRole: 'SCORER'
    },
    Umpire: {
      roles: ['UMPIRE', 'ADMIN', 'SUPER_ADMIN', 'SCORER'],
      portalName: 'Official Umpire Console',
      loginRole: 'UMPIRE'
    },
    Team: {
      roles: ['TEAM', 'COACH', 'ADMIN', 'SUPER_ADMIN'],
      portalName: 'Team Portal',
      loginRole: 'TEAM'
    },
    Admin: {
      roles: ['ADMIN', 'SUPER_ADMIN'],
      portalName: 'Administrator Portal',
      loginRole: 'ADMIN'
    },
    SuperAdmin: {
      roles: ['ADMIN', 'SUPER_ADMIN'],
      portalName: 'Super Admin Console',
      loginRole: 'ADMIN'
    },
    Content: {
      roles: ['CONTENT', 'ADMIN', 'SUPER_ADMIN'],
      portalName: 'Content Staff Portal',
      loginRole: 'ADMIN'
    }
  };

  const rule = protectionMap[normScreen];
  if (!rule) {
    // Public screen ('Home', 'Login', 'AdminLogin', 'Registration', 'Scorecard')
    return { allowed: true };
  }

  // 1. Check if authenticated
  if (!user || !user.role) {
    return {
      allowed: false,
      reason: 'UNAUTHENTICATED',
      portalName: rule.portalName,
      loginRole: rule.loginRole,
      message: `Please log in first to access the ${rule.portalName}.`
    };
  }

  // 2. Check role authorization
  const userRole = (user.role || '').toUpperCase();
  const isAllowed = rule.roles.includes(userRole);

  if (!isAllowed) {
    const roleLabel =
      userRole === 'COACH' ? 'Team Coach' : userRole === 'PLAYER' ? 'Player' : userRole;
    return {
      allowed: false,
      reason: 'ROLE_MISMATCH',
      portalName: rule.portalName,
      loginRole: rule.loginRole,
      message: `Access Denied: Your account is registered as "${roleLabel}". You do not have permission to access the ${rule.portalName}.`
    };
  }

  return { allowed: true };
}

function showAccessAlert(message: string, title: string = 'Access Restricted') {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(message);
  } else {
    Alert.alert(title, message);
  }
}

interface AppNavigationContextType {
  currentScreen: AppScreenName;
  navigate: (screen: AppScreenName, params?: any) => void;
  params: any;
  goBack: () => void;
}

const AppNavigationContext = createContext<AppNavigationContextType>({
  currentScreen: 'Home',
  navigate: () => {},
  params: null,
  goBack: () => {}
});

export const useAppNavigation = () => {
  const context = useContext(AppNavigationContext);
  const localParams = useLocalSearchParams();
  const currentPath = usePathname() || '/';

  const resolveScreenFromPath = (path: string): AppScreenName => {
    if (!path || path === '/') return 'Home';
    if (path.includes('login') && path.includes('admin')) return 'AdminLogin';
    if (path.includes('login')) return 'Login';
    if (path.includes('register')) return 'Registration';
    if (path.includes('super-admin')) return 'SuperAdmin';
    if (path.includes('admin')) return 'Admin';
    if (path.includes('team-detail') || path.includes('team-profile')) return 'TeamDetail';
    if (path.includes('team') || path.includes('coach')) return 'Team';
    if (path.includes('player-detail') || path.includes('player-profile')) return 'PlayerDetail';
    if (path.includes('player')) return 'Player';
    if (path.includes('umpire')) return 'Umpire';
    if (path.includes('scorer')) return 'Scorer';
    if (path.includes('scorecard')) return 'Scorecard';
    return 'Home';
  };

  const navigate = useCallback((screenName: AppScreenName, screenParams?: any) => {
    try {
      switch (screenName) {
        case 'Home':
          router.push('/');
          break;
        case 'Login':
          router.push({ pathname: '/login', params: screenParams });
          break;
        case 'AdminLogin':
          router.push({ pathname: '/admin-login', params: screenParams });
          break;
        case 'Registration':
          if (screenParams?.initialRole) {
            const role = String(screenParams.initialRole).toLowerCase();
            router.push({ pathname: `/register/${role}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/register', params: screenParams });
          }
          break;
        case 'Scorecard':
          if (screenParams?.matchId) {
            router.push({ pathname: '/scorecard/[matchId]', params: screenParams });
          } else {
            router.push({ pathname: '/scorecard', params: screenParams });
          }
          break;
        case 'TeamDetail':
          if (screenParams?.teamId || screenParams?.id) {
            const tId = screenParams.teamId || screenParams.id;
            router.push({ pathname: `/team-detail/${tId}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/team-detail' as any, params: screenParams });
          }
          break;
        case 'Team':
        case 'Coach':
          if (screenParams?.tab || screenParams?.initialTab) {
            const tab = String(screenParams.tab || screenParams.initialTab).toLowerCase();
            router.push({ pathname: `/team/${tab}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/team', params: screenParams });
          }
          break;
        case 'PlayerDetail':
          if (screenParams?.playerId || screenParams?.id) {
            const pId = screenParams.playerId || screenParams.id;
            router.push({ pathname: `/player-detail/${pId}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/player-detail' as any, params: screenParams });
          }
          break;
        case 'Player': {
          const cleanParams: Record<string, string> = {};
          if (screenParams && typeof screenParams === 'object') {
            for (const [k, v] of Object.entries(screenParams)) {
              if (k !== 'user' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
                cleanParams[k] = String(v);
              }
            }
          }
          if (screenParams?.tab || screenParams?.initialTab) {
            const tab = String(screenParams.tab || screenParams.initialTab).toLowerCase();
            router.push({ pathname: `/player/${tab}` as any, params: cleanParams });
          } else {
            router.push({ pathname: '/player', params: cleanParams });
          }
          break;
        }
        case 'Admin':
        case 'SuperAdmin': {
          const curUser = getCurrentUser();
          const isSuper = screenName === 'SuperAdmin' || Boolean(curUser?.is_super_admin || (curUser?.role || '').toUpperCase() === 'SUPER_ADMIN');
          const baseRoute = isSuper ? '/super-admin' : '/admin';
          const safeParams: Record<string, any> | undefined = screenParams
            ? Object.fromEntries(Object.entries(screenParams).filter(([k, v]) => k !== 'user' && (typeof v !== 'object' || v === null)))
            : undefined;
          if (safeParams?.tab || safeParams?.activeTab) {
            const tab = String(safeParams.tab || safeParams.activeTab).toLowerCase();
            router.push({ pathname: `${baseRoute}/${tab}` as any, params: safeParams });
          } else {
            router.push({ pathname: baseRoute as any, params: safeParams });
          }
          break;
        }
        case 'Umpire':
          if (screenParams?.tab || screenParams?.initialTab) {
            const tab = String(screenParams.tab || screenParams.initialTab).toLowerCase();
            router.push({ pathname: `/umpire/${tab}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/umpire', params: screenParams });
          }
          break;
        case 'Scorer':
          if (screenParams?.initialScreen || screenParams?.scorerScreen) {
            const scr = String(screenParams.initialScreen || screenParams.scorerScreen).toLowerCase();
            router.push({ pathname: `/scorer/${scr}` as any, params: screenParams });
          } else {
            router.push({ pathname: '/scorer', params: screenParams });
          }
          break;
        default:
          router.push('/');
      }
      return;
    } catch (e) {
      if (context && context.navigate) {
        context.navigate(screenName, screenParams);
      }
    }
  }, [context]);

  const goBack = useCallback(() => {
    try {
      if (router.canGoBack()) {
        router.back();
        return;
      }
      router.replace('/');
      return;
    } catch (e) {
      if (context && context.goBack) {
        context.goBack();
      }
    }
  }, [context]);

  const currentScreen = resolveScreenFromPath(currentPath) || context?.currentScreen || 'Home';
  const effectiveParams = localParams && Object.keys(localParams).length > 0 ? localParams : context?.params;

  return {
    currentScreen,
    navigate,
    params: effectiveParams,
    goBack
  };
};

interface AppNavigatorProps {
  children?: React.ReactNode;
  initialScreen?: AppScreenName;
  renderScreenContent?: (
    currentScreen: AppScreenName,
    navigate: (screen: AppScreenName, params?: any) => void,
    params: any
  ) => React.ReactNode;
}

export default function AppNavigator({
  children,
  initialScreen = 'Home',
  renderScreenContent
}: AppNavigatorProps) {
  // Resolve initial screen from URL on Web while enforcing authentication & role protection
  const resolveInitialRoute = (): { screen: AppScreenName; initialParams?: any } => {
    let requested: AppScreenName = initialScreen;
    let urlParams: any = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      const p = (window.location.pathname + window.location.search + window.location.hash).toLowerCase();
      const search = window.location.search;
      const getQuery = (key: string) => {
        const match = search.match(new RegExp(`[?&]${key}=([^&]+)`, 'i'));
        return match && match[1] ? decodeURIComponent(match[1]) : null;
      };

      // When accessing the root URL or opening a new tab without explicit route, ALWAYS load Home
      if (pathname === '/' || pathname === '' || pathname === '/home') {
        requested = 'Home';
        urlParams = null;
      }
      else if (p.includes('admin/login') || p.includes('admin-login')) requested = 'AdminLogin';
      else if (p.includes('umpire')) {
        requested = 'Umpire';
        const tab = getQuery('tab');
        const matchId = getQuery('matchId');
        if (tab || matchId) {
          urlParams = {
            ...(tab ? { initialTab: tab } : {}),
            ...(matchId ? { matchId } : {})
          };
        }
      }
      else if (p.includes('milestone')) {
        requested = 'Scorer';
        urlParams = { initialScreen: 'MilestoneGallery' };
      }
      else if (p.includes('scorer')) {
        requested = 'Scorer';
        const sScreen = getQuery('scorerScreen');
        const matchId = getQuery('matchId');
        if (sScreen || matchId) {
          urlParams = {
            ...(sScreen ? { initialScreen: sScreen } : {}),
            ...(matchId ? { matchId } : {})
          };
        }
      }
      else if (p.includes('player-detail') || p.includes('player-profile')) {
        requested = 'PlayerDetail';
        const playerId = getQuery('playerId') || getQuery('id');
        const playerName = getQuery('playerName') || getQuery('name');
        if (playerId || playerName) {
          urlParams = {
            ...(playerId ? { playerId } : {}),
            ...(playerName ? { playerName } : {})
          };
        }
      }
      else if (p.includes('player')) {
        requested = 'Player';
        const tab = getQuery('tab');
        if (tab) urlParams = { initialTab: tab };
      }
      else if (p.includes('team-detail') || p.includes('team-profile')) {
        requested = 'TeamDetail';
        const teamId = getQuery('teamId') || getQuery('id');
        const teamName = getQuery('teamName') || getQuery('name');
        if (teamId || teamName) {
          urlParams = {
            ...(teamId ? { teamId } : {}),
            ...(teamName ? { teamName } : {})
          };
        }
      }
      else if (p.includes('team') || p.includes('coach')) {
        requested = 'Team';
        const tab = getQuery('tab');
        if (tab) urlParams = { initialTab: tab };
      }
      else if (p.includes('admin')) {
        requested = 'Admin';
        const tab = getQuery('tab');
        if (tab) urlParams = { tab, activeTab: tab };
      }
      else if (p.includes('scorecard')) {
        requested = 'Scorecard';
        const matchId = getQuery('matchId');
        if (matchId) {
          urlParams = { matchId };
        }
      }
      else if (p.includes('login')) requested = 'Login';
      else if (p.includes('register')) requested = 'Registration';
      else {
        requested = 'Home';
        urlParams = null;
      }
    }

    const user = getCurrentUser();
    const access = checkScreenAccess(requested, user);

    if (!access.allowed) {
      if (access.reason === 'UNAUTHENTICATED') {
        const isTargetAdmin = requested === 'Admin' || requested === 'SuperAdmin';
        const targetLoginScreen: AppScreenName = isTargetAdmin ? 'AdminLogin' : 'Login';
        const targetLoginRoute = requested === 'SuperAdmin' ? '/superadmin' : (isTargetAdmin ? '/admin/login' : '/login');

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          try {
            window.history.replaceState({ appScreen: targetLoginScreen }, '', targetLoginRoute);
          } catch (e) {}
        }
        return {
          screen: targetLoginScreen,
          initialParams: { initialRole: access.loginRole, attemptedScreen: requested, notice: access.message }
        };
      } else {
        const fallback = getUserDashboardScreen(user);
        const fallbackRoute =
          fallback === 'Player' ? '/player' :
          fallback === 'Team' ? '/team' :
          fallback === 'Scorer' ? '/scorer' :
          fallback === 'Umpire' ? '/umpire' :
          fallback === 'SuperAdmin' ? '/super-admin' :
          fallback === 'Admin' ? '/admin' : '/';

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          try {
            window.history.replaceState({ appScreen: fallback }, '', fallbackRoute);
          } catch (e) {}
        }
        return { screen: fallback };
      }
    }

    return { screen: requested, initialParams: urlParams };
  };

  const [initialResolved] = useState(resolveInitialRoute);
  const [screenHistory, setScreenHistory] = useState<AppScreenName[]>([initialResolved.screen]);
  const [params, setParams] = useState<any>(initialResolved.initialParams || null);

  const currentScreen = screenHistory[screenHistory.length - 1] || 'Home';

  const updateBrowserUrl = (targetScreen: AppScreenName, screenParams?: any) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        let route = '/';
        if (targetScreen === 'AdminLogin') route = '/admin/login';
        else if (targetScreen === 'Login') route = '/login';
        else if (targetScreen === 'Registration') route = '/register';
        else if (targetScreen === 'Scorecard') {
          const m = screenParams?.matchId || localStorage.getItem('cfvd_last_scorecard_match_id');
          route = m ? `/scorecard?matchId=${m}` : '/scorecard';
        }
        else if (targetScreen === 'Scorer') {
          const s = screenParams?.initialScreen || screenParams?.scorerScreen || localStorage.getItem('cfvd_last_scorer_screen');
          const m = screenParams?.matchId || localStorage.getItem('cfvd_last_scorer_match_id');
          const scrSlug =
            s === 'MatchSetup' || s === 'setup' ? 'setup' :
            s === 'LiveScoring' || s === 'live' ? 'live' :
            s === 'Scorecard' || s === 'scorecard' ? 'scorecard' :
            s === 'MilestoneGallery' || s === 'gallery' ? 'gallery' : '';
          const base = scrSlug ? `/scorer/${scrSlug}` : '/scorer';
          route = m && scrSlug ? `${base}?matchId=${m}` : (m ? `${base}?matchId=${m}` : base);
        }
        else if (targetScreen === 'Umpire') {
          const t = screenParams?.initialTab || screenParams?.tab || localStorage.getItem('cfvd_umpire_active_tab');
          const m = screenParams?.matchId || localStorage.getItem('cfvd_umpire_active_match_id');
          const slug = t && t !== 'overview' ? (t === 'currentMatch' ? 'current-match' : t) : '';
          const base = slug ? `/umpire/${slug}` : '/umpire';
          route = m ? `${base}?matchId=${m}` : base;
        }
        else if (targetScreen === 'SuperAdmin' || targetScreen === 'Admin') {
          const curUser = getCurrentUser();
          const isSuper = targetScreen === 'SuperAdmin' || Boolean(curUser?.is_super_admin || (curUser?.role || '').toUpperCase() === 'SUPER_ADMIN');
          const base = isSuper ? '/super-admin' : '/admin';
          const rawTab = screenParams?.tab || screenParams?.activeTab;
          const tabSlug = rawTab ? String(rawTab).replace(/_/g, '-') : '';
          route = tabSlug && tabSlug !== 'overview' ? `${base}/${tabSlug}` : base;
        }
        else if (targetScreen === 'Player') {
          const tab = screenParams?.tab || localStorage.getItem('cfvd_player_active_tab');
          route = tab && tab !== 'overview' ? `/player/${tab}` : '/player';
        }
        else if (targetScreen === 'Team' || targetScreen === 'Coach') {
          const tab = screenParams?.tab || localStorage.getItem('cfvd_team_active_tab');
          route = tab && tab !== 'overview' ? `/team/${tab}` : '/team';
        }
        else if (targetScreen === 'Content') route = '/admin';
        else if (targetScreen === 'Home') route = '/';

        localStorage.setItem('cfvd_last_app_screen', targetScreen);
        const currentFull = window.location.pathname + window.location.search;
        if (currentFull !== route) {
          window.history.replaceState({ appScreen: targetScreen }, '', route);
        }
      } catch (e) {}
    }
  };

  const navigate = useCallback((screen: AppScreenName, screenParams?: any) => {
    const targetScreen: AppScreenName = screen === 'Coach' ? 'Team' : screen;
    const user = getCurrentUser();
    const access = checkScreenAccess(targetScreen, user);

    if (!access.allowed) {
      if (access.reason === 'UNAUTHENTICATED') {
        const isTargetAdmin = targetScreen === 'Admin';
        const targetLoginScreen: AppScreenName = isTargetAdmin ? 'AdminLogin' : 'Login';
        // Redirect to Login (or AdminLogin if accessing Admin) directly without alert popup
        setParams({ initialRole: access.loginRole, attemptedScreen: targetScreen, ...screenParams });
        setScreenHistory((prev) => [...prev.filter((s) => s !== targetLoginScreen), targetLoginScreen]);
        updateBrowserUrl(targetLoginScreen);
        return;
      }

      // Role mismatch: show alert and bounce to user's permitted portal
      showAccessAlert(access.message || 'Access Denied.');
      const userPortal = getUserDashboardScreen(user);
      updateBrowserUrl(userPortal);
      if (currentScreen !== userPortal && userPortal !== 'Home') {
        setParams(null);
        setScreenHistory((prev) => [...prev.filter((s) => s !== userPortal), userPortal]);
      }
      return;
    }

    setParams(screenParams || null);

    if (targetScreen === 'Home') {
      setScreenHistory(['Home']);
    } else {
      setScreenHistory((prev) => [...prev.filter((s) => s !== targetScreen), targetScreen]);
    }

    updateBrowserUrl(targetScreen);
  }, [currentScreen]);

  const goBack = useCallback(() => {
    setScreenHistory((prev) => {
      const next: AppScreenName[] = prev.length <= 1 ? ['Home'] : prev.slice(0, prev.length - 1);
      const targetScreen: AppScreenName = next[next.length - 1] || 'Home';
      updateBrowserUrl(targetScreen);
      return next;
    });
  }, []);

  // Sync browser back/forward buttons on Web with authentication guards
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const handlePopState = (e: PopStateEvent) => {
        let requested: AppScreenName = 'Home';
        if (e.state && e.state.appScreen) {
          requested = e.state.appScreen;
        } else {
          const path = window.location.pathname.toLowerCase();
          if (path.includes('admin/login') || path.includes('admin-login')) requested = 'AdminLogin';
          else if (path.includes('admin')) requested = 'Admin';
          else if (path.includes('umpire')) requested = 'Umpire';
          else if (path.includes('scorer')) requested = 'Scorer';
          else if (path.includes('player-detail') || path.includes('player-profile')) requested = 'PlayerDetail';
          else if (path.includes('player')) requested = 'Player';
          else if (path.includes('team-detail') || path.includes('team-profile')) requested = 'TeamDetail';
          else if (path.includes('team') || path.includes('coach')) requested = 'Team';
          else if (path.includes('login')) requested = 'Login';
          else if (path.includes('register')) requested = 'Registration';
          else requested = 'Home';
        }

        const user = getCurrentUser();
        const access = checkScreenAccess(requested, user);

        if (!access.allowed) {
          if (access.reason === 'UNAUTHENTICATED') {
            const isTargetAdmin = requested === 'Admin';
            const targetLoginScreen: AppScreenName = isTargetAdmin ? 'AdminLogin' : 'Login';
            setParams({ initialRole: access.loginRole, attemptedScreen: requested });
            setScreenHistory([targetLoginScreen]);
            updateBrowserUrl(targetLoginScreen);
            return;
          }

          showAccessAlert(access.message || 'Access Denied.');
          const fallback = getUserDashboardScreen(user);
          setScreenHistory([fallback]);
          updateBrowserUrl(fallback);
          return;
        }

        setScreenHistory((prev) => [...prev, requested]);
      };

      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
    }
  }, []);

  return (
    <AppNavigationContext.Provider value={{ currentScreen, navigate, params, goBack }}>
      <View style={styles.container}>
        <ErrorBoundary fallbackTitle="Application Error" onReset={() => navigate('Home')}>
          {renderScreenContent ? renderScreenContent(currentScreen, navigate, params) : children}
        </ErrorBoundary>
      </View>
    </AppNavigationContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#020612'
  }
});
