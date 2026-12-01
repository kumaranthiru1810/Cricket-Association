import React, { useCallback, useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import CfvdPageLayout, { cfvdSharedStyles } from '../../components/common/CfvdPageLayout';
import CricketPreloader from '../../components/common/CricketPreloader';
import { ScorerApi, resolveImageUrl } from '../../services/api';
import { DEFAULT_CFVD_PAGES, CfvdPagesConfig } from '../../constants/cfvdPages';

export default function CfvdOurStoryPage() {
  const [data, setData] = useState<CfvdPagesConfig['ourStory']>(DEFAULT_CFVD_PAGES.ourStory);
  const [loading, setLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      ScorerApi.getCfvdPages()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && res?.pages?.ourStory) {
            setData(res.pages.ourStory);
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
      activeRoute="/cfvd/our-story"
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

      <View style={cfvdSharedStyles.grid}>
        {data.milestones.map((item, idx) => {
          const itemImg = item.imageUrl ? resolveImageUrl(item.imageUrl) : null;
          return (
            <View key={`${item.era}-${idx}`} style={cfvdSharedStyles.infoTile}>
              {!!itemImg && (
                <Image source={{ uri: itemImg }} style={styles.cardImage} resizeMode="cover" />
              )}
              <View style={cfvdSharedStyles.tileBadge}>
                <Text style={cfvdSharedStyles.tileBadgeText}>{item.era}</Text>
              </View>
              <Text style={cfvdSharedStyles.tileTitle}>{item.title}</Text>
              <Text style={cfvdSharedStyles.tileBody}>{item.description}</Text>
            </View>
          );
        })}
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
  cardImage: {
    width: '100%',
    height: 140,
    borderRadius: 8,
    marginBottom: 6,
    backgroundColor: '#e2e8f0'
  }
});
