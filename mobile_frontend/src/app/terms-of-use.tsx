import React from 'react';
import LegalDocumentScreen from '../components/common/LegalDocumentScreen';
import { ScorerApi } from '../services/api';
import { DEFAULT_TERMS_OF_USE_CONFIG } from '../constants/termsOfUse';

export default function TermsOfUseScreen() {
  return (
    <LegalDocumentScreen
      kicker="LEGAL & PLATFORM TERMS"
      badgeLabel="Official Terms"
      loadingLabel="Loading latest Terms and Conditions..."
      defaultConfig={DEFAULT_TERMS_OF_USE_CONFIG}
      fetchConfig={ScorerApi.getTermsOfUse}
    />
  );
}
