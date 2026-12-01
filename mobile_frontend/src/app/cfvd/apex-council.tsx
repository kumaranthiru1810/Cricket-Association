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
import CfvdPageLayout, { CFVD_WEB_FONT, cfvdSharedStyles } from '../../components/common/CfvdPageLayout';
import CricketPreloader from '../../components/common/CricketPreloader';
import { ScorerApi, resolveImageUrl } from '../../services/api';
import { DEFAULT_CFVD_PAGES, CfvdPagesConfig } from '../../constants/cfvdPages';

export default function CfvdApexCouncilPage() {
  const { width } = useWindowDimensions();
  const numCols = width >= 960 ? 3 : width >= 600 ? 2 : 1;
  const cellWidthPct = numCols === 3 ? '33.3333%' : numCols === 2 ? '50%' : '100%';

  const [data, setData] = useState<CfvdPagesConfig['apexCouncil']>(DEFAULT_CFVD_PAGES.apexCouncil);
  const [loading, setLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      ScorerApi.getCfvdPages()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && res?.pages?.apexCouncil) {
            setData(res.pages.apexCouncil);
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

  const bannerUri = data.imageUrl ? resolveImageUrl(data.imageUrl) : null;

  return (
    <CfvdPageLayout
      activeRoute="/cfvd/apex-council"
      kicker={data.kicker}
      title={data.title}
      subtitle={data.subtitle}
    >
      {loading && <CricketPreloader visible={true} fullscreen={false} loop={true} />}

      {!!bannerUri && (
        <Image source={{ uri: bannerUri }} style={styles.bannerImage} resizeMode="cover" />
      )}

      <View style={cfvdSharedStyles.sectionCard}>
        <Text style={cfvdSharedStyles.sectionTitle}>{data.overviewTitle}</Text>
        <Text style={cfvdSharedStyles.paragraph}>{data.overviewText}</Text>
      </View>

      {Array.isArray(data.members) && data.members.length > 0 && (
        <View style={styles.membersGrid}>
          {data.members.map((member, idx) => {
            const photoUri = member.photoUrl ? resolveImageUrl(member.photoUrl) : null;
            return (
              <View
                key={`${member.name}-${idx}`}
                style={[styles.memberCell, { width: cellWidthPct as any }]}
              >
                <View style={styles.portraitFrame}>
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={styles.portraitImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.portraitPlaceholder}>
                      <Ionicons name="person" size={56} color="#64748b" />
                    </View>
                  )}
                </View>
                <Text style={styles.memberName}>{member.name}</Text>
                <Text style={styles.memberRole}>{(member.designation || '').toUpperCase()}</Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={cfvdSharedStyles.grid}>
        {data.pillars.map((item, idx) => (
          <View key={`${item.tag}-${idx}`} style={cfvdSharedStyles.infoTile}>
            <View style={cfvdSharedStyles.tileBadge}>
              <Text style={cfvdSharedStyles.tileBadgeText}>{item.tag}</Text>
            </View>
            <Text style={cfvdSharedStyles.tileTitle}>{item.title}</Text>
            <Text style={cfvdSharedStyles.tileBody}>{item.body}</Text>
          </View>
        ))}
      </View>
    </CfvdPageLayout>
  );
}

const styles = StyleSheet.create({
  bannerImage: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    backgroundColor: '#e2e8f0'
  },
  membersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  memberCell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    backgroundColor: '#ffffff'
  },
  portraitFrame: {
    width: 155,
    height: 175,
    backgroundColor: '#b5bdc4',
    overflow: 'hidden',
    marginBottom: 12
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
    fontSize: 15.5,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 3,
    fontFamily: CFVD_WEB_FONT
  },
  memberRole: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textAlign: 'center',
    fontFamily: CFVD_WEB_FONT
  }
});
