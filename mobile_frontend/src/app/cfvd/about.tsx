import React, { useCallback, useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import CfvdPageLayout, { cfvdSharedStyles } from '../../components/common/CfvdPageLayout';
import CricketPreloader from '../../components/common/CricketPreloader';
import { ScorerApi, resolveImageUrl } from '../../services/api';
import { DEFAULT_CFVD_PAGES, CfvdPagesConfig } from '../../constants/cfvdPages';

export default function CfvdAboutPage() {
  const [data, setData] = useState<CfvdPagesConfig['about']>(DEFAULT_CFVD_PAGES.about);
  const [loading, setLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      ScorerApi.getCfvdPages()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && res?.pages?.about) {
            setData(res.pages.about);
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
      activeRoute="/cfvd/about"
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
        {data.cards.map((card, idx) => {
          const cardImg = card.imageUrl ? resolveImageUrl(card.imageUrl) : null;
          return (
            <View key={`${card.badge}-${idx}`} style={cfvdSharedStyles.infoTile}>
              {!!cardImg && (
                <Image source={{ uri: cardImg }} style={styles.cardImage} resizeMode="cover" />
              )}
              <View style={cfvdSharedStyles.tileBadge}>
                <Text style={cfvdSharedStyles.tileBadgeText}>{card.badge}</Text>
              </View>
              <Text style={cfvdSharedStyles.tileTitle}>{card.title}</Text>
              <Text style={cfvdSharedStyles.tileBody}>{card.body}</Text>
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
