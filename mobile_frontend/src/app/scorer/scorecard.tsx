import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import ScorerNavigator from '../../navigation/ScorerNavigator';

export default function ScorerScorecardRoute() {
  const params = useLocalSearchParams();
  return <ScorerNavigator onExit={() => router.replace('/')} initialParams={{ ...params, initialScreen: 'Scorecard' }} />;
}
