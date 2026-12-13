import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import UmpireDashboardScreen from '../../screens/umpire/UmpireDashboardScreen';

export default function UmpireDynamicSubRoute() {
  const params = useLocalSearchParams();
  const rawTab = typeof params.tab === 'string' ? params.tab : 'overview';
  const tab = (rawTab === 'current-match' || rawTab === 'currentmatch') ? 'currentMatch' : rawTab;

  return (
    <UmpireDashboardScreen
      onExit={() => router.replace('/')}
      initialParams={{ ...params, tab, initialTab: tab }}
    />
  );
}

