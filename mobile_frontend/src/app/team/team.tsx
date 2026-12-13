import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import TeamDashboardScreen from '../../screens/team/TeamDashboardScreen';

export default function TeamProfileTabRoute() {
  const params = useLocalSearchParams();
  return (
    <TeamDashboardScreen
      onExit={() => router.replace('/')}
      initialParams={{ ...params, tab: 'team', initialTab: 'team' }}
    />
  );
}
