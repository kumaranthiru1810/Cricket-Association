import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Image,
  ScrollView,
  useWindowDimensions
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import CfvdPageLayout, { CFVD_WEB_FONT } from '../../components/common/CfvdPageLayout';
import { ScorerApi, resolveImageUrl } from '../../services/api';
import {
  DEFAULT_INFRASTRUCTURE_ITEMS,
  INFRASTRUCTURE_CATEGORIES,
  InfrastructureItem
} from '../../constants/infrastructure';

const IMG_STADIUM_FALLBACK = require('../../../assets/stadium.jpg');

function InfrastructureRow({
  item,
  index,
  isDesktop
}: {
  item: InfrastructureItem;
  index: number;
  isDesktop: boolean;
}) {
  const [imgIdx, setImgIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const imageList = useMemo(() => {
    const rawList = Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : item.imageUrl
        ? [item.imageUrl]
        : [];
    return rawList.map((u) => resolveImageUrl(u)).filter(Boolean) as string[];
  }, [item.images, item.imageUrl]);

  const hasMultipleImages = imageList.length > 1;
  const activeImageUri = imageList[imgIdx % Math.max(imageList.length, 1)] || null;
  const isImageLeft = isDesktop && index % 2 === 1;
  const isLongDesc = (item.description || '').length > 180;

  const textBlock = (
    <View style={[styles.textCol, isDesktop && styles.colHalf]}>
      <Text style={styles.rowTitle}>{item.name}</Text>
      <Text style={styles.rowSubtitle}>
        {`AT ${(item.location || 'VIRUDHUNAGAR DISTRICT').toUpperCase()}`}
      </Text>

      {!!item.description && (
        <Text
          style={styles.rowDescription}
          numberOfLines={!expanded && isLongDesc ? 4 : undefined}
        >
          {item.description}
        </Text>
      )}

      {isLongDesc && (
        <TouchableOpacity
          onPress={() => setExpanded((prev) => !prev)}
          activeOpacity={0.75}
          style={styles.readMoreBtn}
        >
          <Text style={styles.readMoreText}>{expanded ? 'Read Less' : 'Read More'}</Text>
        </TouchableOpacity>
      )}

      {/* Subtle Specs & Amenities */}
      {(!!item.capacity || !!item.pitchType || item.floodlights) && (
        <View style={styles.metaRow}>
          {!!item.capacity && (
            <View style={styles.metaChip}>
              <Ionicons name="people-outline" size={13} color="#0a2540" />
              <Text style={styles.metaChipText}>{item.capacity}</Text>
            </View>
          )}
          {!!item.pitchType && (
            <View style={styles.metaChip}>
              <MaterialCommunityIcons name="cricket" size={13} color="#0a2540" />
              <Text style={styles.metaChipText}>{item.pitchType}</Text>
            </View>
          )}
          {item.floodlights && (
            <View style={[styles.metaChip, styles.floodlightChip]}>
              <Ionicons name="sunny-outline" size={13} color="#b45309" />
              <Text style={[styles.metaChipText, { color: '#b45309' }]}>Floodlit</Text>
            </View>
          )}
        </View>
      )}

      {Array.isArray(item.facilities) && item.facilities.length > 0 && (
        <View style={styles.amenitiesWrap}>
          {item.facilities.map((fac, idx) => (
            <View key={`${item.id}-fac-${idx}`} style={styles.amenityPill}>
              <Text style={styles.amenityText}>{fac}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  const imageBlock = (
    <View style={[styles.imageCol, isDesktop && styles.colHalf]}>
      <View style={[styles.carouselBox, isDesktop && styles.carouselBoxDesktop]}>
        <Image
          source={activeImageUri ? { uri: activeImageUri } : IMG_STADIUM_FALLBACK}
          style={styles.carouselImage}
          resizeMode="cover"
        />
        <View style={styles.categoryTag}>
          <Text style={styles.categoryTagText}>{item.category}</Text>
        </View>

        {hasMultipleImages && (
          <>
            <TouchableOpacity
              style={[styles.arrowBtn, styles.arrowLeft]}
              activeOpacity={0.8}
              onPress={() => setImgIdx((prev) => (prev - 1 + imageList.length) % imageList.length)}
            >
              <Ionicons name="chevron-back" size={18} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.arrowBtn, styles.arrowRight]}
              activeOpacity={0.8}
              onPress={() => setImgIdx((prev) => (prev + 1) % imageList.length)}
            >
              <Ionicons name="chevron-forward" size={18} color="#ffffff" />
            </TouchableOpacity>
            <View style={styles.dotsRow}>
              {imageList.map((_, dIdx) => (
                <View
                  key={`dot-${dIdx}`}
                  style={[styles.dot, dIdx === imgIdx && styles.dotActive]}
                />
              ))}
            </View>
          </>
        )}
      </View>
    </View>
  );

  return (
    <View style={[styles.zigZagRow, isDesktop && styles.zigZagRowDesktop]}>
      {isImageLeft ? (
        <>
          {imageBlock}
          {textBlock}
        </>
      ) : isDesktop ? (
        <>
          {textBlock}
          {imageBlock}
        </>
      ) : (
        <>
          {imageBlock}
          {textBlock}
        </>
      )}
    </View>
  );
}

export default function CfvdInfrastructurePage() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [items, setItems] = useState<InfrastructureItem[]>(DEFAULT_INFRASTRUCTURE_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      ScorerApi.getInfrastructure()
        .then((res: any) => {
          if (!active) return;
          if (res?.success && Array.isArray(res.items) && res.items.length > 0) {
            setItems(res.items);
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

  const categories = useMemo(() => {
    const present = new Set(items.map((i) => i.category).filter(Boolean));
    const ordered = INFRASTRUCTURE_CATEGORIES.filter((c) => present.has(c));
    for (const c of present) {
      if (!ordered.includes(c as any)) ordered.push(c as any);
    }
    return ['ALL', ...ordered];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'ALL') return items;
    return items.filter((i) => i.category === selectedCategory);
  }, [items, selectedCategory]);

  return (
    <CfvdPageLayout
      activeRoute="/cfvd/infrastructure"
      kicker="CFVD • STADIUMS, GROUNDS & FACILITIES"
      title="Infrastructure"
      subtitle="District stadiums, turf wickets, sports chambers, and training facilities supporting competitive cricket across Virudhunagar."
    >
      {/* Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              activeOpacity={0.75}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                {cat === 'ALL' ? 'All Facilities' : cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#d97706" />
          <Text style={styles.loadingText}>Loading CFVD infrastructure &amp; venues...</Text>
        </View>
      ) : filteredItems.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No Facilities Found</Text>
          <Text style={styles.emptyText}>
            No infrastructure entries are currently listed under this category.
          </Text>
        </View>
      ) : (
        <View style={styles.rowsContainer}>
          {filteredItems.map((item, idx) => (
            <React.Fragment key={item.id}>
              <InfrastructureRow item={item} index={idx} isDesktop={isDesktop} />
              {idx < filteredItems.length - 1 && <View style={styles.rowDivider} />}
            </React.Fragment>
          ))}
        </View>
      )}
    </CfvdPageLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 8
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#faf8f3',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  filterPillActive: {
    backgroundColor: '#0a2540',
    borderColor: '#0a2540'
  },
  filterPillText: {
    color: '#334155',
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: CFVD_WEB_FONT
  },
  filterPillTextActive: {
    color: '#f5c43d'
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10
  },
  loadingText: {
    color: '#64748b',
    fontSize: 13.5,
    fontWeight: '600',
    fontFamily: CFVD_WEB_FONT
  },
  emptyBox: {
    padding: 24,
    borderRadius: 12,
    backgroundColor: '#faf8f3',
    borderWidth: 1,
    borderColor: '#e5dfd0',
    gap: 6
  },
  emptyTitle: {
    color: '#0e184e',
    fontSize: 16,
    fontWeight: '800',
    fontFamily: CFVD_WEB_FONT
  },
  emptyText: {
    color: '#475569',
    fontSize: 13.5,
    fontFamily: CFVD_WEB_FONT
  },
  rowsContainer: {
    gap: 28,
    paddingTop: 8
  },
  zigZagRow: {
    flexDirection: 'column',
    gap: 18,
    alignItems: 'stretch'
  },
  zigZagRowDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 32
  },
  colHalf: {
    flex: 1,
    minWidth: 0
  },
  textCol: {
    gap: 8,
    justifyContent: 'center'
  },
  rowTitle: {
    color: '#0a2540',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    fontFamily: CFVD_WEB_FONT
  },
  rowSubtitle: {
    color: '#e59a1a',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 4,
    fontFamily: CFVD_WEB_FONT
  },
  rowDescription: {
    color: '#334155',
    fontSize: 14,
    lineHeight: 22,
    fontFamily: CFVD_WEB_FONT
  },
  readMoreBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 2
  },
  readMoreText: {
    color: '#b45309',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: CFVD_WEB_FONT
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  floodlightChip: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a'
  },
  metaChipText: {
    color: '#0a2540',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: CFVD_WEB_FONT
  },
  amenitiesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4
  },
  amenityPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  amenityText: {
    color: '#334155',
    fontSize: 11.5,
    fontWeight: '600',
    fontFamily: CFVD_WEB_FONT
  },
  imageCol: {
    width: '100%'
  },
  carouselBox: {
    width: '100%',
    height: 220,
    borderRadius: 6,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0f172a',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 3
  },
  carouselBoxDesktop: {
    height: 310
  },
  carouselImage: {
    width: '100%',
    height: '100%'
  },
  categoryTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(4, 10, 27, 0.78)'
  },
  categoryTagText: {
    color: '#f5c43d',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: CFVD_WEB_FONT
  },
  arrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  arrowLeft: {
    left: 10
  },
  arrowRight: {
    right: 10
  },
  dotsRow: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.45)'
  },
  dotActive: {
    backgroundColor: '#f5c43d',
    width: 18
  },
  rowDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    width: '100%'
  }
});
