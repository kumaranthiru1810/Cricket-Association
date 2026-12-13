import React, { useState, useEffect } from 'react';
import { StyleSheet, SafeAreaView, Platform, Alert } from 'react-native';
import { getCurrentUser } from '../services/api';

import ScorerAuthScreen from '../screens/scorer/ScorerAuthScreen';
import ScorerDashboardScreen from '../screens/scorer/ScorerDashboardScreen';
import MatchSetupScreen from '../screens/scorer/MatchSetupScreen';
import LiveScoringScreen from '../screens/scorer/LiveScoringScreen';
import ScorecardScreen from '../screens/scorer/ScorecardScreen';
import MilestoneGalleryScreen from '../screens/scorer/MilestoneGalleryScreen';
import SharedBackground from '../components/scorer/SharedBackground';
import {
  ScreenName,
  ScorerNavigationContext,
  useScorerNavigation,
  ScorerNavigationContextType
} from './ScorerNavigationContext';

import ErrorBoundary from '../components/common/ErrorBoundary';

export { ScorerNavigationContext, useScorerNavigation };
export type { ScreenName, ScorerNavigationContextType };

interface Props {
  onExit: (targetScreen?: any) => void;
  initialParams?: any;
}

export default function ScorerNavigator({ onExit, initialParams }: Props) {
  const screenToPath = (scr: ScreenName) => {
    switch (scr) {
      case 'MatchSetup': return '/scorer/setup';
      case 'LiveScoring': return '/scorer/live';
      case 'Scorecard': return '/scorer/scorecard';
      case 'MilestoneGallery': return '/scorer/gallery';
      case 'Dashboard':
      default:
        return '/scorer';
    }
  };

  const resolveInitialRoute = (): { screen: ScreenName; initialParams?: any } => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const seg = url.pathname.toLowerCase().replace(/^\/scorer\/?/, '').split('/')[0];
        const qMatchId = url.searchParams.get('matchId');
        const finalMatchId = qMatchId || initialParams?.matchId;
        if (seg === 'setup' || seg === 'matchsetup') {
          return { screen: 'MatchSetup', initialParams: { ...(initialParams || {}), ...(finalMatchId ? { matchId: finalMatchId } : {}) } };
        }
        if (seg === 'live' || seg === 'livescoring') {
          return { screen: 'LiveScoring', initialParams: { ...(initialParams || {}), ...(finalMatchId ? { matchId: finalMatchId } : {}) } };
        }
        if (seg === 'scorecard') {
          return { screen: 'Scorecard', initialParams: { ...(initialParams || {}), ...(finalMatchId ? { matchId: finalMatchId } : {}) } };
        }
        if (seg === 'gallery' || seg === 'milestonegallery') {
          return { screen: 'MilestoneGallery', initialParams: { ...(initialParams || {}), ...(finalMatchId ? { matchId: finalMatchId } : {}) } };
        }
        const qScreen = url.searchParams.get('scorerScreen');
        if (qScreen && ['Dashboard', 'MatchSetup', 'LiveScoring', 'Scorecard', 'MilestoneGallery'].includes(qScreen)) {
          return { screen: qScreen as ScreenName, initialParams: { ...(initialParams || {}), ...(finalMatchId ? { matchId: finalMatchId } : {}) } };
        }
      } catch (_e) {}
    }
    return { screen: initialParams?.initialScreen || 'Dashboard', initialParams };
  };

  const initialRoute = resolveInitialRoute();
  const [currentScreen, setCurrentScreen] = useState<ScreenName>(initialRoute.screen);
  const [params, setParams] = useState<any>(initialRoute.initialParams || null);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_last_scorer_screen', currentScreen);
        const mId = params?.matchId || (currentScreen !== 'Dashboard' ? localStorage.getItem('cfvd_last_scorer_match_id') : null);
        if (mId && currentScreen !== 'Dashboard') {
          localStorage.setItem('cfvd_last_scorer_match_id', mId);
        } else if (currentScreen === 'Dashboard') {
          localStorage.removeItem('cfvd_last_scorer_match_id');
        }
        const targetPath = screenToPath(currentScreen);
        const search = mId && currentScreen !== 'Dashboard' ? `?matchId=${mId}` : '';
        const newUrl = window.location.origin + targetPath + search;
        if (window.location.pathname + window.location.search !== targetPath + search) {
          window.history.replaceState({ appScreen: 'Scorer', scorerScreen: currentScreen, matchId: mId }, '', newUrl);
        }
      } catch (e) {}
    }
  }, [currentScreen, params]);

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      if (onExit) onExit('Home');
      return;
    }
    const role = (user.role || '').toUpperCase();
    if (role !== 'SCORER' && role !== 'ADMIN' && role !== 'UMPIRE') {
      if (onExit) onExit('Home');
      return;
    }
  }, [onExit]);

  const navigate = (screen: ScreenName, screenParams?: any) => {
    setCurrentScreen(screen);
    const combinedParams = { ...(params || {}), ...(screenParams || {}) };
    setParams(combinedParams);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_last_scorer_screen', screen);
        if (combinedParams?.matchId && screen !== 'Dashboard') {
          localStorage.setItem('cfvd_last_scorer_match_id', combinedParams.matchId);
        } else if (screen === 'Dashboard') {
          localStorage.removeItem('cfvd_last_scorer_match_id');
        }

        const mId = screen !== 'Dashboard' ? (combinedParams?.matchId || localStorage.getItem('cfvd_last_scorer_match_id')) : null;
        const targetPath = screenToPath(screen);
        const search = mId ? `?matchId=${mId}` : '';
        const newUrl = window.location.origin + targetPath + search;
        window.history.replaceState({ appScreen: 'Scorer', scorerScreen: screen, matchId: mId }, '', newUrl);
      } catch (e) {}
    }
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'Auth': return <ScorerAuthScreen />;
      case 'Dashboard': return <ScorerDashboardScreen />;
      case 'MatchSetup': return <MatchSetupScreen />;
      case 'LiveScoring': return <LiveScoringScreen />;
      case 'Scorecard':
        return (
          <ScorecardScreen
            initialMatchId={params?.matchId}
            initialParams={params}
            onExit={() => {
              if (params?.returnTo === 'LiveScoring' && params?.matchId && params?.status !== 'COMPLETED' && params?.status !== 'Completed') {
                navigate('LiveScoring', { matchId: params.matchId });
              } else {
                navigate('Dashboard');
              }
            }}
          />
        );
      case 'MilestoneGallery':
        return <MilestoneGalleryScreen />;
      default: return <ScorerAuthScreen />;
    }
  };

  return (
    <ScorerNavigationContext.Provider value={{ currentScreen, navigate, params, onExit }}>
      <SharedBackground>
        <SafeAreaView style={styles.container}>
          <ErrorBoundary
            fallbackTitle="Scorer Console Error"
            onReset={() => navigate('Dashboard')}
          >
            {renderScreen()}
          </ErrorBoundary>
        </SafeAreaView>
      </SharedBackground>
    </ScorerNavigationContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden'
  }
});
