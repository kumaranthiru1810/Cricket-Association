import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import TeamDashboardScreen from '../../screens/team/TeamDashboardScreen';

export default function TeamScorecardRoute() {
  const params = useLocalSearchParams();
  return (
    <TeamDashboardScreen
      onExit={() => router.replace('/')}
      initialParams={{ ...params, tab: 'scorecard', initialTab: 'scorecard' }}
    />
  );
}
