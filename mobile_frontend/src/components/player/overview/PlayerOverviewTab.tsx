import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  Platform,
} from 'react-native';
import {
  OVERVIEW_COLORS,
  OVERVIEW_FONTS,
  computeEstimatedRange,
  computeKpiSparklines,
} from './overviewTheme';
import {
  SparklineChart,
  CareerSemicircleGauge,
  RatingTrendLineChart,
  SkillRadarChart,
  RatingBuiltStackedBar,
} from './OverviewCharts';

export interface PlayerOverviewTabProps {
  profile: any;
  photoUrl: string | null;
  careerRatings: any;
  matchRatings: any[];
  matches: any[];
  statistics: any;
  districtBenchmarks: any;
  loading: {
    profile: boolean;
    career: boolean;
    matches: boolean;
    stats: boolean;
    district: boolean;
  };
  errors: {
    career: string | null;
    matches: string | null;
    stats: string | null;
    district: string | null;
  };
  onRetryCareer: () => void;
  onRetryMatches: () => void;
  onRetryStats: () => void;
  onRetryDistrict: () => void;
  onUploadPhoto: () => void;
  onOpenHowRatingsWork: () => void;
  onSelectTab: (tab: 'overview' | 'matches' | 'statistics' | 'profile') => void;
}

const SkeletonBlock = ({ width = '100%', height = 16 }: { width?: number | string; height?: number }) => (
  <View
    style={{
      width: width as any,
      height,
      borderRadius: 6,
      backgroundColor: OVERVIEW_COLORS.trackMuted,
    }}
  />
);

const CardError = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <View style={{ paddingVertical: 10, gap: 8 }}>
    <Text style={{ fontSize: 12, color: OVERVIEW_COLORS.red, fontFamily: OVERVIEW_FONTS.body }}>{message}</Text>
    <TouchableOpacity
      onPress={onRetry}
      accessibilityRole="button"
      accessibilityLabel="Retry loading section"
      style={styles.retryBtn}
    >
      <Text style={styles.retryBtnText}>Retry</Text>
    </TouchableOpacity>
  </View>
);

export const PlayerOverviewTab: React.FC<PlayerOverviewTabProps> = ({
  profile,
  photoUrl,
  careerRatings,
  matchRatings,
  matches,
  statistics,
  districtBenchmarks,
  loading,
  errors,
  onRetryCareer,
  onRetryMatches,
  onRetryStats,
  onRetryDistrict,
  onUploadPhoto,
  onOpenHowRatingsWork,
}) => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 768 && width < 1024;
  const isMobile = width < 768;

  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  // Filter out flagged or null-overall rows before any chart/table rendering
  const cleanMatchRatings = useMemo(
    () =>
      (matchRatings || []).filter(
        (r) => !r?.data_quality_flag && r?.overall_rating !== null && r?.overall_rating !== undefined
      ),
    [matchRatings]
  );

  const hasMatches = cleanMatchRatings.length > 0 && (careerRatings?.matches_count ?? cleanMatchRatings.length) > 0;

  const estimatedRange = useMemo(
    () => computeEstimatedRange(cleanMatchRatings, careerRatings?.overall_rating),
    [cleanMatchRatings, careerRatings?.overall_rating]
  );

  const sparklines = useMemo(() => computeKpiSparklines(cleanMatchRatings), [cleanMatchRatings]);

  const trendPoints = useMemo(() => {
    const chrono = [...cleanMatchRatings]
      .sort((a, b) => new Date(a.match_date || 0).getTime() - new Date(b.match_date || 0).getTime())
      .slice(-10);
    return chrono.map((r, idx) => ({
      label: `M${idx + 1}`,
      value: Number(r.overall_rating),
    }));
  }, [cleanMatchRatings]);

  const nextMatch = useMemo(() => {
    const upcoming = (matches || []).filter((m) => ['SCHEDULED', 'LIVE', 'INNINGS_BREAK'].includes(String(m?.status || '').toUpperCase()));
    if (!upcoming.length) return null;
    upcoming.sort((a, b) => new Date(a.matchDate || a.match_date || 0).getTime() - new Date(b.matchDate || b.match_date || 0).getTime());
    return upcoming[0];
  }, [matches]);

  const photoStatus = String(
    profile?.photo_verification_status || profile?.player_details?.photo_verification_status || ''
  ).toUpperCase();
  const photoReason = profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason || '';

  const playerName = profile?.name || 'Player';
  const playerRole = profile?.role || profile?.playing_role || 'Player';
  const playerStatus = String(profile?.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'Approved' : (profile?.status || 'Approved');
  const playerId = profile?.id || '';

  const kpiCards = [
    {
      label: 'MATCHES',
      value: statistics?.matches ?? statistics?.batting?.matches ?? statistics?.bowling?.matches ?? careerRatings?.matches_count ?? 0,
      series: sparklines.matches,
    },
    {
      label: 'RUNS',
      value: statistics?.runs ?? statistics?.batting?.runs ?? 0,
      series: sparklines.runs,
    },
    {
      label: 'WICKETS',
      value: statistics?.wickets ?? statistics?.bowling?.wickets ?? 0,
      series: sparklines.wickets,
    },
    {
      label: 'BAT AVERAGE',
      value: (() => {
        const avg = statistics?.battingAvg ?? statistics?.batting?.average;
        return avg !== undefined && avg !== null ? Number(avg).toFixed(1) : '0.0';
      })(),
      series: sparklines.batAvg,
    },
    {
      label: 'STRIKE RATE',
      value: (() => {
        const sr = statistics?.strikeRate ?? statistics?.batting?.strikeRate;
        return sr !== undefined && sr !== null ? Math.round(Number(sr)) : 0;
      })(),
      series: sparklines.strikeRate,
    },
    {
      label: 'ECONOMY',
      value: (() => {
        const eco = statistics?.economy ?? statistics?.bowling?.economy;
        return eco !== undefined && eco !== null ? Number(eco).toFixed(1) : '0.0';
      })(),
      series: sparklines.economy,
    },
  ];

  const completenessItems = [
    {
      label: photoStatus === 'REJECTED' ? 'Passport photo (rejected)' : photoStatus === 'PENDING' || photoStatus === 'NEEDS_REVIEW' ? 'Passport photo (under review)' : 'Passport photo',
      done: photoStatus === 'VERIFIED' || photoStatus === 'APPROVED' || photoStatus === 'AUTO_PASS' || (Boolean(photoUrl) && photoStatus !== 'REJECTED'),
    },
    { label: 'Phone number', done: Boolean(profile?.mobile || profile?.phone) },
    { label: 'Email', done: Boolean(profile?.email) },
    { label: 'Club and playing style', done: Boolean((profile?.clubChoice || profile?.club_choice) && (profile?.battingStyle || profile?.batting_style)) },
  ];

  const renderPhotoBanner = () => {
    if (!photoStatus || photoStatus === 'NONE' || photoStatus === 'VERIFIED' || photoStatus === 'APPROVED' || photoStatus === 'AUTO_PASS') {
      return null;
    }
    if (photoStatus === 'REJECTED') {
      return (
        <View style={styles.photoRejectedBar} accessibilityRole="alert">
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.photoRejectedTitle}>Passport photo rejected</Text>
            {photoReason ? <Text style={styles.photoRejectedSub}>{photoReason}</Text> : null}
          </View>
          <TouchableOpacity
            onPress={onUploadPhoto}
            accessibilityRole="button"
            accessibilityLabel="Upload new photo"
            style={styles.uploadPhotoBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.uploadPhotoBtnText}>Upload new photo</Text>
          </TouchableOpacity>
        </View>
      );
    }
    // PENDING / NEEDS_REVIEW -> neutral Under review bar (no red)
    return (
      <View style={styles.photoReviewBar}>
        <Text style={styles.photoReviewTitle}>Passport photo under review</Text>
        <Text style={styles.photoReviewSub}>Your uploaded photo is awaiting administrator verification.</Text>
      </View>
    );
  };

  const renderNextMatchCard = () => (
    <View style={styles.panel}>
      <Text style={styles.sectionLabel}>NEXT MATCH</Text>
      {loading.matches ? (
        <View style={{ gap: 8 }}>
          <SkeletonBlock width="70%" height={18} />
          <SkeletonBlock width="50%" height={14} />
        </View>
      ) : errors.matches ? (
        <CardError message={errors.matches} onRetry={onRetryMatches} />
      ) : nextMatch ? (
        <View style={{ gap: 4 }}>
          <Text style={styles.nextMatchTeams}>
            {(typeof nextMatch.teamA === 'object' ? nextMatch.teamA?.name || nextMatch.teamA?.shortName : nextMatch.teamA) || nextMatch.team_a_name || 'Team A'} vs {(typeof nextMatch.teamB === 'object' ? nextMatch.teamB?.name || nextMatch.teamB?.shortName : nextMatch.teamB) || nextMatch.team_b_name || 'Team B'}
          </Text>
          <Text style={styles.nextMatchMeta}>
            {nextMatch.matchDate || nextMatch.match_date || nextMatch.date
              ? new Date(nextMatch.matchDate || nextMatch.match_date || nextMatch.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
              : 'TBD'}
            {nextMatch.venue ? ` | ${nextMatch.venue}` : ''}
          </Text>
        </View>
      ) : (
        <Text style={styles.mutedText}>No upcoming matches scheduled yet.</Text>
      )}
    </View>
  );

  const renderProfileCompletenessCard = () => (
    <View style={styles.panel}>
      <Text style={styles.sectionLabel}>PROFILE COMPLETENESS</Text>
      <View style={{ gap: 8 }}>
        {completenessItems.map((item) => (
          <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: item.done ? OVERVIEW_COLORS.accent : '#FFFFFF',
                borderWidth: 1.5,
                borderColor: item.done ? OVERVIEW_COLORS.accentDarkText : OVERVIEW_COLORS.ink,
              }}
            />
            <Text style={{ fontSize: 13, color: OVERVIEW_COLORS.ink, fontFamily: OVERVIEW_FONTS.body }}>
              {item.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.pageWrap}>
      {/* 1. Player Strip */}
      <View style={styles.playerStrip}>
        <View style={styles.avatarWrap}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={styles.avatarImg} resizeMode="cover" />
          ) : (
            <View style={styles.avatarPlaceholder} />
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.playerName}>{playerName}</Text>
          <Text style={styles.playerMeta}>
            {playerId ? `${playerId} | ` : ''}{playerRole} | {playerStatus}
          </Text>
        </View>
      </View>

      {/* 2. Slim Photo Action Bar (hidden when approved/none) */}
      {renderPhotoBanner()}

      {/* Full Overview Dashboard (shows zero/empty states when 0 matches, populates live as matches are played) */}
      <View style={{ gap: 14 }}>
        {/* 3. KPI Row */}
        <View style={[styles.kpiGrid, isDesktop && { flexWrap: 'nowrap' }]}>
          {kpiCards.map((kpi) => (
            <View
              key={kpi.label}
              style={[
                styles.kpiCard,
                isDesktop ? { flex: 1, minWidth: 0, paddingHorizontal: 12 } : isTablet ? { width: '31.8%' } : { width: '47.8%' },
              ]}
            >
              <Text style={styles.sectionLabel}>{kpi.label}</Text>
              {loading.stats ? (
                <SkeletonBlock width="60%" height={24} />
              ) : errors.stats ? (
                <CardError message="Failed" onRetry={onRetryStats} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
                  <Text style={styles.kpiValue}>{kpi.value}</Text>
                  {kpi.series.length >= 2 && (
                    <SparklineChart data={kpi.series} label={`${kpi.label} trend sparkline`} />
                  )}
                </View>
              )}
            </View>
          ))}
        </View>

        {/* 4. Three Panels: Career Gauge | Rating per Match | Skill Radar */}
        <View style={isDesktop ? styles.threeColRow : { gap: 14 }}>
          {/* (a) Career Rating Semicircle Gauge */}
          <View style={[styles.panel, isDesktop ? { flex: 1 } : null]}>
            <Text style={styles.sectionLabel}>CAREER RATING</Text>
            {loading.career ? (
              <View style={{ gap: 10, paddingVertical: 20 }}>
                <SkeletonBlock height={110} />
                <SkeletonBlock width="50%" height={18} />
              </View>
            ) : errors.career ? (
              <CardError message={errors.career} onRetry={onRetryCareer} />
            ) : (
              <View style={{ gap: 10 }}>
                <CareerSemicircleGauge
                  rating={hasMatches ? (careerRatings?.overall_rating ?? null) : null}
                  range={estimatedRange}
                  confidence={careerRatings?.confidence}
                  matchesCount={careerRatings?.matches_count}
                />
                <View style={styles.confidencePill}>
                  <Text style={styles.confidencePillText}>
                    {hasMatches && careerRatings?.confidence && careerRatings.confidence !== 'No Data'
                      ? `${careerRatings.confidence}, ${careerRatings.matches_count} match${careerRatings.matches_count === 1 ? '' : 'es'}`
                      : '0 matches played'}
                  </Text>
                </View>
                <Text style={styles.mutedText}>
                  {!hasMatches
                    ? 'Play your first match to get your rating (0 to 10).'
                    : estimatedRange
                      ? 'Shaded range shows where your true rating likely lies. It narrows as you play more matches.'
                      : 'Play 2+ rated matches to see your estimated range band.'}
                </Text>
                <TouchableOpacity
                  onPress={onOpenHowRatingsWork}
                  accessibilityRole="button"
                  accessibilityLabel="How ratings work"
                  style={{ minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={styles.linkText}>How ratings work</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* (b) Rating per Match vs District Average */}
          <View style={[styles.panel, isDesktop ? { flex: 1.15 } : null]}>
            <Text style={styles.sectionLabel}>RATING PER MATCH</Text>
            {loading.matches ? (
              <SkeletonBlock height={165} />
            ) : errors.matches ? (
              <CardError message={errors.matches} onRetry={onRetryMatches} />
            ) : trendPoints.length >= 2 ? (
              <RatingTrendLineChart
                points={trendPoints}
                districtAvg={districtBenchmarks?.overall_avg ?? null}
              />
            ) : (
              <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 16, gap: 6 }}>
                <Text style={styles.mutedText}>
                  Play at least 2 rated matches to view your match-by-match rating trend.
                </Text>
              </View>
            )}
          </View>

          {/* (c) Skill Profile Radar */}
          <View style={[styles.panel, isDesktop ? { flex: 1 } : null]}>
            <Text style={styles.sectionLabel}>SKILL PROFILE</Text>
            {loading.career ? (
              <SkeletonBlock height={190} />
            ) : errors.career ? (
              <CardError message={errors.career} onRetry={onRetryCareer} />
            ) : (
              <View style={{ gap: 6 }}>
                <SkillRadarChart
                  player={
                    hasMatches && careerRatings?.components
                      ? careerRatings.components
                      : { batting: 0, bowling: 0, fielding: 0, impact: 0 }
                  }
                  district={districtBenchmarks?.components_median ?? null}
                />
                {!hasMatches && (
                  <Text style={[styles.mutedText, { textAlign: 'center' }]}>
                    Skill breakdown populates after your first match.
                  </Text>
                )}
                {errors.district ? (
                  <CardError message="District benchmark unavailable" onRetry={onRetryDistrict} />
                ) : null}
              </View>
            )}
          </View>
        </View>

        {/* 5. Bottom Grid: Recent Matches Table + Right Column */}
        <View style={isDesktop ? styles.bottomTwoCol : { gap: 14 }}>
          {/* Left: Recent Matches Table */}
          <View style={[styles.panel, isDesktop ? { flex: 1.45 } : null]}>
            <Text style={styles.sectionLabel}>RECENT MATCHES</Text>
            {loading.matches ? (
              <View style={{ gap: 8 }}>
                <SkeletonBlock height={28} />
                <SkeletonBlock height={28} />
                <SkeletonBlock height={28} />
              </View>
            ) : errors.matches ? (
              <CardError message={errors.matches} onRetry={onRetryMatches} />
            ) : (
              <View>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.th, { flex: 0.9, paddingRight: 6 }]}>MATCH</Text>
                  <Text style={[styles.th, { flex: 0.85, paddingRight: 6 }]}>FORMAT</Text>
                  {!isMobile && <Text style={[styles.th, { flex: 1.35, paddingRight: 6 }]}>OPPONENT</Text>}
                  <Text style={[styles.th, { flex: 0.7, textAlign: 'right' }]}>BAT</Text>
                  <Text style={[styles.th, { flex: 0.7, textAlign: 'right' }]}>BOWL</Text>
                  <Text style={[styles.th, { flex: 0.7, textAlign: 'right' }]}>FIELD</Text>
                  <Text style={[styles.th, { flex: 0.7, textAlign: 'right' }]}>IMP</Text>
                  <Text style={[styles.th, { flex: 1.2, textAlign: 'right' }]}>RATING</Text>
                </View>
                {cleanMatchRatings.length === 0 ? (
                  <View style={{ paddingVertical: 20 }}>
                    <Text style={styles.mutedText}>
                      No completed match ratings recorded yet. Your match-by-match breakdown will appear here after your first match.
                    </Text>
                  </View>
                ) : (
                  cleanMatchRatings.slice(0, 8).map((r, idx) => {
                    const id = String(r.match_id || idx);
                    const isExpanded = expandedMatchId === id;
                    const ov = Number(r.overall_rating);
                    return (
                      <View key={id}>
                        <TouchableOpacity
                          onPress={() => setExpandedMatchId(isExpanded ? null : id)}
                          accessibilityRole="button"
                          accessibilityLabel={`Match ${r.match_id}, rating ${ov.toFixed(1)}, press for breakdown`}
                          style={styles.tableRow}
                        >
                          <Text style={[styles.tdBold, { flex: 0.9, paddingRight: 6 }]} numberOfLines={1}>{r.match_id}</Text>
                          <Text style={[styles.td, { flex: 0.85, paddingRight: 6 }]} numberOfLines={1}>{r.format || 'T20'}</Text>
                          {!isMobile && (
                            <Text style={[styles.td, { flex: 1.35, paddingRight: 6 }]} numberOfLines={1}>
                              {r.opponent || r.tournament_name || 'District Match'}
                            </Text>
                          )}
                          <Text style={[styles.tdNum, { flex: 0.7 }]}>{r.batting_rating !== null && r.batting_rating !== undefined ? Number(r.batting_rating).toFixed(1) : '—'}</Text>
                          <Text style={[styles.tdNum, { flex: 0.7 }]}>{r.bowling_rating !== null && r.bowling_rating !== undefined ? Number(r.bowling_rating).toFixed(1) : '—'}</Text>
                          <Text style={[styles.tdNum, { flex: 0.7 }]}>{r.fielding_rating !== null && r.fielding_rating !== undefined ? Number(r.fielding_rating).toFixed(1) : '—'}</Text>
                          <Text style={[styles.tdNum, { flex: 0.7 }]}>{r.impact_rating !== null && r.impact_rating !== undefined ? Number(r.impact_rating).toFixed(1) : '—'}</Text>
                          <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                            <View style={styles.rowBarTrack}>
                              <View style={[styles.rowBarFill, { width: `${Math.min(100, Math.max(0, ov * 10))}%` }]} />
                            </View>
                            <Text style={styles.tdBold}>{ov.toFixed(1)}</Text>
                          </View>
                        </TouchableOpacity>
                        {isExpanded && (
                          <View style={styles.expandedRowBox}>
                            <Text style={styles.expandedText}>
                              Role: {r.role || 'BATSMAN'} | Runs: {r.match_stats?.runs ?? 0} ({r.match_stats?.balls ?? 0}b) | Wkts: {r.match_stats?.wickets ?? 0}/{r.match_stats?.runs_conceded ?? 0}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}
          </View>

          {/* Right Column: How Rating is Built + Next Match + Profile Completeness */}
          <View style={[{ gap: 14 }, isDesktop ? { flex: 1 } : null]}>
            <View style={styles.panel}>
              <Text style={styles.sectionLabel}>
                HOW {hasMatches && careerRatings?.overall_rating !== null && careerRatings?.overall_rating !== undefined ? Number(careerRatings.overall_rating).toFixed(1) : '0.0'} IS BUILT
              </Text>
              {hasMatches && careerRatings?.contributions && (careerRatings?.contributions_coverage ?? 0) > 0 ? (
                <RatingBuiltStackedBar
                  contributions={careerRatings.contributions}
                  shrinkageAdjustment={careerRatings.shrinkage_adjustment ?? null}
                  coverage={careerRatings.contributions_coverage ?? 1}
                  contribCount={careerRatings.contributions_count ?? careerRatings.matches_count ?? 0}
                  totalMatches={careerRatings.matches_count ?? 0}
                />
              ) : (
                <View style={{ gap: 8 }}>
                  <View style={{ height: 14, borderRadius: 4, backgroundColor: OVERVIEW_COLORS.trackMuted }} />
                  <Text style={styles.mutedText}>
                    Batting 0.0 · Bowling 0.0 · Impact 0.0 · Bonuses 0.0
                  </Text>
                </View>
              )}
            </View>

            {renderNextMatchCard()}
            {renderProfileCompletenessCard()}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  pageWrap: {
    backgroundColor: OVERVIEW_COLORS.pageBg,
    gap: 14,
    paddingBottom: 24,
  },
  playerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: OVERVIEW_COLORS.trackMuted,
  },
  avatarImg: {
    width: 44,
    height: 44,
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: OVERVIEW_COLORS.trackMuted,
  },
  playerName: {
    fontSize: 18,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.heading,
  },
  playerMeta: {
    fontSize: 12.5,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
  photoRejectedBar: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.red,
    borderLeftWidth: 4,
    borderRadius: 10,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  photoRejectedTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.red,
    fontFamily: OVERVIEW_FONTS.heading,
  },
  photoRejectedSub: {
    fontSize: 12,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
  uploadPhotoBtn: {
    backgroundColor: OVERVIEW_COLORS.accent,
    borderRadius: 8,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadPhotoBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.body,
  },
  photoReviewBar: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    borderRadius: 10,
    padding: 16,
    gap: 4,
  },
  photoReviewTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.heading,
  },
  photoReviewSub: {
    fontSize: 12,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
  panel: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    borderRadius: 10,
    padding: 16,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  kpiCard: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    borderRadius: 10,
    padding: 16,
    gap: 8,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.heading,
    fontVariant: ['tabular-nums'],
  },
  threeColRow: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'stretch',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'stretch',
  },
  bottomTwoCol: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  confidencePill: {
    alignSelf: 'flex-start',
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.accent,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  confidencePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.accentDarkText,
    fontFamily: OVERVIEW_FONTS.body,
  },
  mutedText: {
    fontSize: 12,
    color: OVERVIEW_COLORS.grey,
    lineHeight: 17,
    fontFamily: OVERVIEW_FONTS.body,
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.accentDarkText,
    textDecorationLine: 'underline',
    fontFamily: OVERVIEW_FONTS.body,
  },
  emptyHeadline: {
    fontSize: 18,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    textAlign: 'center',
    fontFamily: OVERVIEW_FONTS.heading,
  },
  emptySub: {
    fontSize: 12.5,
    color: OVERVIEW_COLORS.grey,
    textAlign: 'center',
    maxWidth: 280,
    fontFamily: OVERVIEW_FONTS.body,
  },
  primaryYellowBtn: {
    backgroundColor: OVERVIEW_COLORS.accent,
    borderRadius: 8,
    paddingHorizontal: 20,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryYellowBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.body,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.body,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: OVERVIEW_COLORS.border,
    paddingBottom: 6,
    marginBottom: 4,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    color: OVERVIEW_COLORS.grey,
    letterSpacing: 0.4,
    fontFamily: OVERVIEW_FONTS.body,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE2',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  } as any,
  td: {
    fontSize: 12,
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.body,
  },
  tdNum: {
    fontSize: 12,
    color: OVERVIEW_COLORS.ink,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    fontFamily: OVERVIEW_FONTS.heading,
  },
  tdBold: {
    fontSize: 12.5,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontVariant: ['tabular-nums'],
    fontFamily: OVERVIEW_FONTS.heading,
  },
  rowBarTrack: {
    width: 34,
    height: 6,
    borderRadius: 3,
    backgroundColor: OVERVIEW_COLORS.trackMuted,
    overflow: 'hidden',
  },
  rowBarFill: {
    height: 6,
    backgroundColor: OVERVIEW_COLORS.accent,
  },
  expandedRowBox: {
    backgroundColor: OVERVIEW_COLORS.pageBg,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    marginVertical: 4,
  },
  expandedText: {
    fontSize: 11.5,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
  nextMatchTeams: {
    fontSize: 15,
    fontWeight: '700',
    color: OVERVIEW_COLORS.ink,
    fontFamily: OVERVIEW_FONTS.heading,
  },
  nextMatchMeta: {
    fontSize: 12,
    color: OVERVIEW_COLORS.grey,
    fontFamily: OVERVIEW_FONTS.body,
  },
});

