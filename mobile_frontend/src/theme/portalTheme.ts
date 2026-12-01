import { Platform } from 'react-native';
import { OVERVIEW_COLORS, OVERVIEW_FONTS } from '../components/player/overview/overviewTheme';

export const PORTAL_COLORS = {
  ...OVERVIEW_COLORS,
  pageBg: '#FBFAF5',
  surface: '#FFFFFF',
  border: '#E9E4D2',
  trackMuted: '#EFECE1',
  yellow: '#F5B800',
  yellowDarkText: '#8A6400',
  yellowSoft: '#FEF7DF',
  ink: '#171717',
  grey: '#5B5B5B',
  red: '#C62828',
  redSoft: '#FFF8F8',
};

export const PORTAL_FONTS = {
  ...OVERVIEW_FONTS,
  heading: Platform.select({
    web: '"Space Grotesk", system-ui, -apple-system, sans-serif',
    default: 'System',
  }),
  body: Platform.select({
    web: '"Inter", system-ui, -apple-system, sans-serif',
    default: 'System',
  }),
  tabular: Platform.select({
    web: { fontVariantNumeric: 'tabular-nums' } as any,
    default: { fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
  }),
};

export const PORTAL_LAYOUT = {
  maxWidth: 1200,
  sectionSpacingDesktop: 80,
  sectionSpacingMobile: 48,
  cardRadius: 10,
  cardPadding: 16,
  cardBorderWidth: 1,
};

export const PORTAL_CARD_STYLE = {
  backgroundColor: PORTAL_COLORS.surface,
  borderRadius: PORTAL_LAYOUT.cardRadius,
  padding: PORTAL_LAYOUT.cardPadding,
  borderWidth: PORTAL_LAYOUT.cardBorderWidth,
  borderColor: PORTAL_COLORS.border,
};
