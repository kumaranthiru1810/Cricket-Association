import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Linking,
  useWindowDimensions,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../../layouts/Header';

const WEB_FONT_FAMILY = Platform.OS === 'web' ? 'Inter, system-ui, -apple-system, sans-serif' : undefined;

export interface LegalDocumentConfig {
  title: string;
  organizationName: string;
  contactEmail: string;
  lastUpdated: string;
  content: string;
}

interface LegalDocumentScreenProps {
  kicker: string;
  badgeLabel: string;
  loadingLabel: string;
  defaultConfig: LegalDocumentConfig;
  fetchConfig: () => Promise<any>;
}

/**
 * Shared screen for rendering database-backed legal documents (Privacy Policy, Terms of Use)
 * matching the CFVD Home page theme and Inter typography.
 */
export default function LegalDocumentScreen({
  kicker,
  badgeLabel,
  loadingLabel,
  defaultConfig,
  fetchConfig
}: LegalDocumentScreenProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [doc, setDoc] = useState<LegalDocumentConfig>(defaultConfig);
  const [loading, setLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      fetchConfig()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && res?.config) {
            setDoc({
              title: res.config.title || defaultConfig.title,
              organizationName: res.config.organizationName || defaultConfig.organizationName,
              contactEmail: res.config.contactEmail || defaultConfig.contactEmail,
              lastUpdated: res.config.lastUpdated || defaultConfig.lastUpdated,
              content: res.config.content || defaultConfig.content
            });
          }
        })
        .catch(() => {
          // Fallback to default config if offline
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [defaultConfig, fetchConfig])
  );

  const paragraphs = doc.content
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Main Website Navbar */}
      <Header />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}
        showsVerticalScrollIndicator={true}
      >
        <View style={[styles.card, isDesktop && styles.cardDesktop]}>
          {/* Header */}
          <View style={styles.headerSection}>
            <Text style={styles.kicker}>{kicker}</Text>
            <Text style={[styles.pageTitle, !isDesktop && styles.pageTitleMobile]}>
              {doc.title}
            </Text>
            <View style={styles.metaRow}>
              <View style={styles.metaChip}>
                <Ionicons name="calendar-outline" size={14} color="#0a2540" />
                <Text style={styles.metaChipText}>Last Modified: {doc.lastUpdated}</Text>
              </View>
              {!!doc.contactEmail && (
                <TouchableOpacity
                  style={styles.metaChip}
                  activeOpacity={0.75}
                  onPress={() => Linking.openURL(`mailto:${doc.contactEmail}`)}
                >
                  <Ionicons name="mail-outline" size={14} color="#b45309" />
                  <Text style={[styles.metaChipText, { color: '#b45309', textDecorationLine: 'underline' }]}>
                    {doc.contactEmail}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color="#d97706" />
              <Text style={styles.loadingText}>{loadingLabel}</Text>
            </View>
          ) : (
            <View style={styles.bodySection}>
              {paragraphs.map((block, idx) => {
                const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
                const firstLine = lines[0] || '';
                const isNumberedHeading = /^\d+\.\s+/.test(firstLine);

                if (isNumberedHeading) {
                  const restLines = lines.slice(1);
                  return (
                    <View key={`sec-${idx}`} style={styles.sectionBlock}>
                      <Text style={styles.sectionHeading}>{firstLine}</Text>
                      {restLines.map((line, lineIdx) => (
                        <Text
                          key={`sec-${idx}-line-${lineIdx}`}
                          style={line.startsWith('•') ? styles.bulletText : styles.paragraphText}
                        >
                          {line}
                        </Text>
                      ))}
                    </View>
                  );
                }

                return (
                  <View key={`para-${idx}`} style={styles.paragraphBlock}>
                    {lines.map((line, lineIdx) => (
                      <Text
                        key={`para-${idx}-line-${lineIdx}`}
                        style={line.startsWith('•') ? styles.bulletText : styles.paragraphText}
                      >
                        {line}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </View>
          )}

          {/* Footer Note */}
          <View style={styles.footerNote}>
            <Text style={styles.footerNoteText}>
              © {new Date().getFullYear()} {doc.organizationName}. All Rights Reserved.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6f2e9'
  },
  topBar: {
    backgroundColor: '#040a1b',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(212, 175, 55, 0.25)',
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  topBarInner: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  topBarInnerMobile: {
    gap: 8
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.38)'
  },
  backBtnText: {
    color: '#f5c43d',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: WEB_FONT_FAMILY
  },
  brandCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 0
  },
  logo: {
    width: 24,
    height: 24,
    borderRadius: 12
  },
  brandTitle: {
    color: '#f5c43d',
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
    fontFamily: WEB_FONT_FAMILY
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)'
  },
  badgeText: {
    color: '#f5c43d',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: WEB_FONT_FAMILY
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
    maxWidth: 960,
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
    fontFamily: WEB_FONT_FAMILY
  },
  pageTitle: {
    color: '#0a2540',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.2,
    marginBottom: 12,
    fontFamily: WEB_FONT_FAMILY
  },
  pageTitleMobile: {
    fontSize: 22
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  metaChipText: {
    color: '#334155',
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: WEB_FONT_FAMILY
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12
  },
  loadingText: {
    color: '#64748b',
    fontSize: 13.5,
    fontWeight: '600',
    fontFamily: WEB_FONT_FAMILY
  },
  bodySection: {
    gap: 18
  },
  sectionBlock: {
    backgroundColor: '#faf8f3',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5dfd0',
    padding: 16,
    gap: 8
  },
  sectionHeading: {
    color: '#0e184e',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 23,
    marginBottom: 4,
    fontFamily: WEB_FONT_FAMILY
  },
  paragraphBlock: {
    gap: 8
  },
  paragraphText: {
    color: '#1e293b',
    fontSize: 14.5,
    lineHeight: 23,
    fontWeight: '400',
    fontFamily: WEB_FONT_FAMILY
  },
  bulletText: {
    color: '#334155',
    fontSize: 14.5,
    lineHeight: 23,
    paddingLeft: 10,
    fontFamily: WEB_FONT_FAMILY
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
    fontFamily: WEB_FONT_FAMILY
  }
});
