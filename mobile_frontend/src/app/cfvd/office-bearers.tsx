import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import CfvdPageLayout, { CFVD_WEB_FONT } from '../../components/common/CfvdPageLayout';
import CricketPreloader from '../../components/common/CricketPreloader';
import { ScorerApi, resolveImageUrl } from '../../services/api';
import { DEFAULT_CFVD_PAGES, CfvdPagesConfig } from '../../constants/cfvdPages';

export default function CfvdOfficeBearersPage() {
  const { width } = useWindowDimensions();
  const numCols = width >= 960 ? 3 : width >= 600 ? 2 : 1;

  const [data, setData] = useState<CfvdPagesConfig['officeBearers']>(DEFAULT_CFVD_PAGES.officeBearers);
  const [loading, setLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      ScorerApi.getCfvdPages()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && res?.pages?.officeBearers) {
            setData(res.pages.officeBearers);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [])
  );

  const cellWidthPct = numCols === 3 ? '33.3333%' : numCols === 2 ? '50%' : '100%';

  return (
    <CfvdPageLayout
      activeRoute="/cfvd/office-bearers"
      kicker={data.kicker}
      title={data.title}
      subtitle={data.subtitle}
    >
      {loading ? (
        <CricketPreloader visible={true} fullscreen={false} loop={true} />
      ) : (
        <View style={styles.tncaGrid}>
          {data.members
            .slice()
            .sort((a, b) => (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER))
            .map((member, idx) => {
            const photoUri = member.photoUrl ? resolveImageUrl(member.photoUrl) : null;
            return (
              <View
                key={`${member.name}-${idx}`}
                style={[styles.tncaCell, { width: cellWidthPct as any }]}
              >
                <View style={styles.portraitFrame}>
                  {photoUri ? (
                    <Image
                      source={{ uri: photoUri }}
                      style={styles.portraitImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.portraitPlaceholder}>
                      <Ionicons name="person" size={64} color="#64748b" />
                    </View>
                  )}
                </View>
                <Text style={styles.memberName}>{member.name}</Text>
                <Text style={styles.memberDesignation}>
                  {(member.designation || '').toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </CfvdPageLayout>
  );
}

const styles = StyleSheet.create({
  tncaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  tncaCell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'flex-start',
    backgroundColor: '#ffffff'
  },
  portraitFrame: {
    width: 175,
    height: 195,
    backgroundColor: '#b5bdc4',
    overflow: 'hidden',
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  portraitImage: {
    width: '100%',
    height: '100%'
  },
  portraitPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#cbd5e1'
  },
  memberName: {
    color: '#0e184e',
    fontSize: 16.5,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
    fontFamily: CFVD_WEB_FONT
  },
  memberDesignation: {
    color: '#475569',
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    textAlign: 'center',
    fontFamily: CFVD_WEB_FONT
  }
});
