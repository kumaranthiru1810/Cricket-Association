import React from 'react';
import LegalDocumentScreen from '../components/common/LegalDocumentScreen';
import { ScorerApi } from '../services/api';
import { DEFAULT_PRIVACY_POLICY_CONFIG } from '../constants/privacyPolicy';

export default function PrivacyPolicyScreen() {
  return (
    <LegalDocumentScreen
      kicker="LEGAL & DATA PROTECTION"
      badgeLabel="Official Policy"
      loadingLabel="Loading latest Privacy Policy..."
      defaultConfig={DEFAULT_PRIVACY_POLICY_CONFIG}
      fetchConfig={ScorerApi.getPrivacyPolicy}
    />
  );
}
