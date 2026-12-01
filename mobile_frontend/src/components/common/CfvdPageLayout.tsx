import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '../../layouts/Header';

export const CFVD_WEB_FONT = Platform.OS === 'web' ? 'Inter, system-ui, -apple-system, sans-serif' : undefined;

interface CfvdPageLayoutProps {
  activeRoute?: string;
  kicker: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/**
 * Shared layout for CFVD informational pages (About, Our Story, Office Bearers, Apex Council, Infrastructure).
 * Matches the Home page background (#f6f2e9), main Header navbar, and Inter typography.
 */
export default function CfvdPageLayout({
  kicker,
  title,
  subtitle,
  children
}: CfvdPageLayoutProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Main Website Navbar */}
      <Header activeNav="cfvd" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}
        showsVerticalScrollIndicator={true}
      >
        <View style={[styles.card, isDesktop && styles.cardDesktop]}>
          <View style={styles.headerSection}>
            <Text style={styles.kicker}>{kicker}</Text>
            <Text style={[styles.pageTitle, !isDesktop && styles.pageTitleMobile]}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>

          <View style={styles.bodyContent}>{children}</View>

          <View style={styles.footerNote}>
            <Text style={styles.footerNoteText}>
              © {new Date().getFullYear()} Cricket Federation of Virudhunagar District (CFVD). All Rights Reserved.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export const cfvdSharedStyles = StyleSheet.create({
  sectionCard: {
    backgroundColor: '#faf8f3',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5dfd0',
    padding: 16,
    gap: 8
  },
  sectionTitle: {
    color: '#0e184e',
    fontSize: 17,
    fontWeight: '800',
    fontFamily: CFVD_WEB_FONT
  },
  paragraph: {
    color: '#1e293b',
    fontSize: 14.5,
    lineHeight: 23,
    fontFamily: CFVD_WEB_FONT
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  infoTile: {
    flexGrow: 1,
    flexBasis: 240,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    gap: 6
  },
  tileBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  tileBadgeText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: CFVD_WEB_FONT
  },
  tileTitle: {
    color: '#0a2540',
    fontSize: 15,
    fontWeight: '800',
    fontFamily: CFVD_WEB_FONT
  },
  tileBody: {
    color: '#475569',
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: CFVD_WEB_FONT
  }
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6f2e9'
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#f6f2e9'
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 40
  },
  scrollContentDesktop: {
    padding: 28,
    paddingBottom: 60
  },
  card: {
    maxWidth: 1360,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)',
    padding: 18,
    shadowColor: '#0a2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3
  },
  cardDesktop: {
    padding: 36
  },
  headerSection: {
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 18,
    marginBottom: 22
  },
  kicker: {
    color: '#d97706',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 6,
    fontFamily: CFVD_WEB_FONT
  },
  pageTitle: {
    color: '#0a2540',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.2,
    marginBottom: 8,
    fontFamily: CFVD_WEB_FONT
  },
  pageTitleMobile: {
    fontSize: 22
  },
  subtitle: {
    color: '#475569',
    fontSize: 14.5,
    lineHeight: 22,
    fontFamily: CFVD_WEB_FONT
  },
  bodyContent: {
    gap: 16
  },
  footerNote: {
    marginTop: 28,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    alignItems: 'center'
  },
  footerNoteText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: CFVD_WEB_FONT
  }
});
