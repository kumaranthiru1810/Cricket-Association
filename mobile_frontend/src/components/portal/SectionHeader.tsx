/**
 * src/components/portal/SectionHeader.tsx
 * Consistent section header (small dark-yellow label, Space Grotesk heading, one-line description)
 * and calm empty state card for the CFVD public portal.
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { PORTAL_COLORS, PORTAL_FONTS, PORTAL_LAYOUT } from '../../theme/portalTheme';

export const SectionHeader: React.FC<{
  label: string;
  title: string;
  description: string;
  rightSlot?: React.ReactNode;
  style?: ViewStyle;
}> = ({ label, title, description, rightSlot, style }) => (
  <View style={[styles.wrap, style]}>
    <View style={styles.leftCol}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
    {rightSlot ? <View style={styles.rightCol}>{rightSlot}</View> : null}
  </View>
);

export const CalmEmptyState: React.FC<{
  title: string;
  message: string;
  minHeight?: number;
}> = ({ title, message, minHeight = 140 }) => (
  <View style={[styles.emptyCard, { minHeight }]}>
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptyMessage}>{message}</Text>
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 24,
  },
  leftCol: {
    flex: 1,
    minWidth: 240,
  },
  rightCol: {
    flexShrink: 0,
  },
  label: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  title: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 26,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    letterSpacing: -0.3,
  },
  description: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 14,
    color: PORTAL_COLORS.grey,
    marginTop: 4,
    lineHeight: 20,
  },
  emptyCard: {
    backgroundColor: PORTAL_COLORS.surface,
    borderRadius: PORTAL_LAYOUT.cardRadius,
    padding: PORTAL_LAYOUT.cardPadding,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 15,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    textAlign: 'center',
  },
  emptyMessage: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    color: PORTAL_COLORS.grey,
    textAlign: 'center',
    maxWidth: 460,
  },
});
