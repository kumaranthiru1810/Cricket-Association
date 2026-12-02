import React, { useEffect, useRef, useState } from 'react';
import { Stack, usePathname } from 'expo-router';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from '../components/common/ErrorBoundary';
import VideoPreloader from '../components/common/VideoPreloader';
import CricketPreloader from '../components/common/CricketPreloader';
import '../utils/sweetalert';

export default function RootLayout() {
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (Platform.OS === 'web') {
      // index.html executes the initial web intro video on first load
      return false;
    }
    return true;
  });

  const [showCricketPreloader, setShowCricketPreloader] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return (window as any).__cfvdIsFirstLoad === false;
    }
    return false;
  });

  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevPathnameRef.current === null) {
      prevPathnameRef.current = pathname;
      return;
    }
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      setShowCricketPreloader(true);
    }
  }, [pathname]);

  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#020612', width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
      <ErrorBoundary>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: '#020612', width: '100%', maxWidth: '100%', overflow: 'hidden' }
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="admin-login" />
          <Stack.Screen name="superadmin" />
          <Stack.Screen name="super-admin/index" />
          <Stack.Screen name="admin/index" />
          <Stack.Screen name="team/index" />
          <Stack.Screen name="player/index" />
          <Stack.Screen name="umpire/index" />
          <Stack.Screen name="scorer/index" />
          <Stack.Screen name="scorecard/index" />
          <Stack.Screen name="privacy-policy" />
          <Stack.Screen name="terms-of-use" />
          <Stack.Screen name="preloader" />
          <Stack.Screen name="cfvd/about" />
          <Stack.Screen name="cfvd/our-story" />
          <Stack.Screen name="cfvd/office-bearers" />
          <Stack.Screen name="cfvd/apex-council" />
          <Stack.Screen name="cfvd/infrastructure" />
          <Stack.Screen name="+not-found" options={{ title: 'Page Not Found' }} />
        </Stack>
        {showPreloader && (
          <VideoPreloader mode="intro" muted={true} onComplete={() => setShowPreloader(false)} />
        )}
        {showCricketPreloader && (
          <CricketPreloader
            visible={true}
            fullscreen={true}
            loop={false}
            onComplete={() => setShowCricketPreloader(false)}
          />
        )}
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
