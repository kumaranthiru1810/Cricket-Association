/**
 * src/theme/portalTheme.ts
 * Shared design tokens for CFVD Public Portal & Player Overview.
 * Re-exports OVERVIEW_COLORS & OVERVIEW_FONTS from overviewTheme.ts so all surfaces
 * share one consistent white / #FBFAF5 / #F5B800 / #8A6400 / #171717 / #5B5B5B palette.
 */

import { Platform, TextStyle, ViewStyle } from 'react-native';
import { OVERVIEW_COLORS, OVERVIEW_FONTS } from '../components/player/overview/overviewTheme';

export const PORTAL_COLORS = {
  ...OVERVIEW_COLORS,
};

export const PORTAL_FONTS = {
  ...OVERVIEW_FONTS,
};

export const PORTAL_LAYOUT = {
  maxWidth: 1200,
  sectionGapDesktop: 80,
  sectionGapMobile: 48,
  cardRadius: 10,
  cardPadding: 16,
  cardBorderWidth: 1,
};

export const TABULAR_NUMS_STYLE: TextStyle = Platform.select({
  web: { fontVariant: ['tabular-nums'] as any },
  default: { fontVariant: ['tabular-nums'] },
}) as TextStyle;

export const PORTAL_CARD_STYLE: ViewStyle = {
  backgroundColor: PORTAL_COLORS.surface,
  borderRadius: PORTAL_LAYOUT.cardRadius,
  padding: PORTAL_LAYOUT.cardPadding,
  borderWidth: PORTAL_LAYOUT.cardBorderWidth,
  borderColor: PORTAL_COLORS.border,
};

export const WEB_FOCUS_RING_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap');
  :focus-visible {
    outline: 2px solid #F5B800 !important;
    outline-offset: 2px !important;
  }
  @keyframes cfvdShimmer {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(100%); }
  }
  @keyframes cfvdLivePulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.42; }
  }
  @keyframes cfvdTickerScroll {
    0% { transform: translateX(0%); }
    100% { transform: translateX(-50%); }
  }
  .cfvd-live-pulse {
    animation: cfvdLivePulse 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }
  .cfvd-ticker-track {
    display: flex;
    flex-direction: row;
    width: max-content;
    animation: cfvdTickerScroll 28s linear infinite;
  }
  .cfvd-ticker-wrap:hover .cfvd-ticker-track,
  .cfvd-ticker-wrap:focus-within .cfvd-ticker-track {
    animation-play-state: paused !important;
  }
  @media (prefers-reduced-motion: reduce) {
    .cfvd-live-pulse {
      animation: none !important;
      opacity: 1 !important;
    }
    .cfvd-ticker-track {
      animation: none !important;
    }
  }
`;
