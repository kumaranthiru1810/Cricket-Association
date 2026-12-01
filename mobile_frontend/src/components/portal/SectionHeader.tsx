import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PORTAL_COLORS, PORTAL_FONTS } from '../../theme/portalTheme';

export interface SectionHeaderProps {
  label: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  rightSlot?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  label,
  title,
  description,
  align = 'left',
  rightSlot,
}) => {
  const isCentered = align === 'center';
  return (
    <View style={[styles.wrap, isCentered && styles.wrapCentered]}>
      <View style={[styles.textCol, isCentered && { alignItems: 'center' }]}>
        <Text style={[styles.label, isCentered && { textAlign: 'center' }]}>{label}</Text>
        <Text style={[styles.title, isCentered && { textAlign: 'center' }]}>{title}</Text>
        {description ? (
          <Text style={[styles.description, isCentered && { textAlign: 'center' }]} numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  wrapCentered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 220,
    gap: 4,
  },
  label: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.yellowDarkText,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 26,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    letterSpacing: -0.4,
    lineHeight: 32,
  },
  description: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 14.5,
    color: PORTAL_COLORS.grey,
    lineHeight: 21,
    maxWidth: 640,
  },
  rightSlot: {
    flexShrink: 0,
  },
});

export default SectionHeader;
