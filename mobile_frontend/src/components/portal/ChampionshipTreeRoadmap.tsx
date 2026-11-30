import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  ActivityIndicator,
  Animated,
  Platform,
  useWindowDimensions,
  AccessibilityInfo
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { router } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { ScorerApi, resolveImageUrl } from '../../services/api';

export interface TeamBrief {
  id: string | null;
  name: string;
  logo_url?: string;
  captain_name?: string;
}

export interface MatchNode {
  id: string | null;
  label?: string;
  status: string;
  match_date?: string;
  match_time?: string;
  venue?: string;
  score_a?: string;
  score_b?: string;
  result_summary?: string;
  winner_id?: string | null;
  winner_name?: string | null;
  teamA: TeamBrief;
  teamB: TeamBrief;
}

export interface GroupTeamRow {
  team_id: string;
  team_name: string;
  logo_url?: string;
  captain_name?: string;
  played: number;
  won: number;
  lost: number;
  points: number;
  nrr: number;
  qualified: boolean;
}

export interface GroupNode {
  key: string;
  name: string;
  teams: GroupTeamRow[];
  matches: MatchNode[];
}

export interface SuperBranchNode {
  key: string;
  name: string;
  sourceGroups: string[];
  standings: Array<{
    team_id: string;
    team_name: string;
    logo_url?: string;
    played: number;
    won: number;
    lost: number;
    points: number;
    nrr: number;
    isWinner: boolean;
  }>;
  matches: MatchNode[];
  winner: TeamBrief | null;
}

export interface RoadmapResponse {
  success: boolean;
  tournaments: Array<{ id: string; name: string; short_name: string; season: string; status: string }>;
  tournament: { id: string; name: string; short_name: string; season: string; status: string; tournament_type: string; venue: string } | null;
  groupStage: GroupNode[];
  superLeague: SuperBranchNode[];
  semiFinals: MatchNode[];
  grandFinal: MatchNode | null;
  trophy: {
    unlocked: boolean;
    title: string;
    champion: { id: string; name: string; logo_url?: string; captain_name?: string; winning_score?: string } | null;
    runnerUp: { id: string; name: string; logo_url?: string } | null;
    finalResult: string;
  };
}

// Bright White + Yellow + Crimson Red Sports Palette (No Dark Theme)
const STAGE_COLORS = {
  trophy: '#D97706',
  grandFinal: '#D97706',
  semiFinal: '#DC2626',
  superLeague: '#EA580C',
  groupStage: '#CA8A04'
};

const TeamCrest: React.FC<{ logoUrl?: string; name?: string; size?: number; tint?: string }> = ({
  logoUrl,
  name,
  size = 24,
  tint = '#DC2626'
}) => {
  const resolved = logoUrl ? resolveImageUrl(logoUrl) : '';
  if (resolved) {
    return (
      <Image
        source={{ uri: resolved }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#FEF3C7',
          borderWidth: 1.5,
          borderColor: tint
        }}
        resizeMode="cover"
      />
    );
  }
  const initials = String(name || 'T').trim().slice(0, 2).toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#FEF3C7',
        borderWidth: 1.5,
        borderColor: tint,
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Text style={{ fontSize: Math.max(8, size * 0.38), fontWeight: '900', color: '#991B1B' }}>{initials}</Text>
    </View>
  );
};

/**
 * Clean Orthogonal Bracket Connector (matching Image 1's sleek tournament tree lines)
 */
const BracketConnector: React.FC<{
  color: string;
  splitBottom?: boolean;
  height?: number;
  active?: boolean;
}> = ({ color, splitBottom = true, height = 26, active = false }) => {
  const w = 400;
  const midX = w / 2;
  const midY = height / 2;
  const leftX = w * 0.25;
  const rightX = w * 0.75;

  return (
    <View style={{ width: '100%', height, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        {splitBottom ? (
          <>
            <Path
              d={`M ${midX} 0 L ${midX} ${midY} M ${leftX} ${midY} L ${rightX} ${midY} M ${leftX} ${midY} L ${leftX} ${height} M ${rightX} ${midY} L ${rightX} ${height}`}
              stroke={color}
              strokeOpacity={active ? 0.95 : 0.65}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Circle cx={midX} cy={midY} r={3.5} fill={color} />
          </>
        ) : (
          <>
            <Path
              d={`M ${midX} 0 L ${midX} ${height}`}
              stroke={color}
              strokeOpacity={active ? 0.95 : 0.7}
              strokeWidth={2.4}
              fill="none"
            />
            <Circle cx={midX} cy={midY} r={3.5} fill={color} />
          </>
        )}
      </Svg>
    </View>
  );
};

export const ChampionshipTreeRoadmap: React.FC<{
  previewData?: RoadmapResponse | null;
  compact?: boolean;
}> = ({ previewData = null, compact = false }) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 640;
  const isSmallMobile = width < 400;

  const [fetchedData, setFetchedData] = useState<RoadmapResponse | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(!previewData);
  const [error, setError] = useState<string>('');
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const data = previewData || fetchedData;

  const [detailModal, setDetailModal] = useState<{
    title: string;
    subtitle?: string;
    accent: string;
    teams: Array<{ team_id: string; team_name: string; logo_url?: string; played: number; won: number; lost: number; points: number; nrr: number; badge?: string }>;
    matches: MatchNode[];
  } | null>(null);

  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion).catch(() => {});
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setReducedMotion(true);
      }
    }
  }, []);

  const loadRoadmap = async (tid?: string) => {
    if (previewData) return;
    setLoading(true);
    setError('');
    try {
      const res: any = await ScorerApi.getTournamentRoadmap(tid);
      if (res && res.success) {
        setFetchedData(res);
        if (res.tournament?.id && !tid) {
          setSelectedTournamentId(res.tournament.id);
        }
      } else {
        setError(res?.message || 'Unable to load championship roadmap.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load championship roadmap.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!previewData) loadRoadmap();
  }, [previewData]);

  useEffect(() => {
    if (reducedMotion || !data?.trophy?.unlocked) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1500, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1500, useNativeDriver: Platform.OS !== 'web' })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [data?.trophy?.unlocked, reducedMotion, glowAnim]);

  const openTeamProfile = (teamId?: string | null) => {
    if (!teamId || previewData) return;
    router.push(`/team/${teamId}` as any);
  };

  const openMatchScorecard = (matchId?: string | null) => {
    if (!matchId || previewData) return;
    router.push(`/scorecard/${matchId}` as any);
  };

  const webCardShadow = Platform.OS === 'web'
    ? ({
        boxShadow: '0 6px 18px rgba(180, 83, 9, 0.10), 0 2px 6px rgba(220, 38, 38, 0.06)'
      } as any)
    : {};

  const getCurrentStageLabel = () => {
    if (!data?.tournament) return 'Group Stage';
    if (data.trophy?.unlocked) return 'Championship Completed';
    if (data.grandFinal?.status === 'LIVE') return 'Grand Final';
    if ((data.semiFinals || []).some((m) => m.status === 'LIVE' || m.status === 'COMPLETED')) return 'Semi-Finals';
    if ((data.superLeague || []).some((sg) => sg.standings.length > 0)) return 'Super League';
    return 'Group Stage';
  };

  const renderTrophyBanner = () => {
    const trophy = data?.trophy;
    if (!trophy) return null;
    const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.65] });

    return (
      <Animated.View
        style={[
          s.trophyBanner,
          webCardShadow,
          compact && { paddingVertical: 10, paddingHorizontal: 12 },
          { shadowOpacity: trophy.unlocked ? (glowOpacity as any) : 0.15 }
        ]}
      >
        <View style={s.trophyBannerRow}>
          <View style={[s.trophyWreathOrb, isSmallMobile && { width: 46, height: 46 }]}>
            <MaterialCommunityIcons
              name="trophy-award"
              size={isSmallMobile ? 26 : 32}
              color={trophy.unlocked ? '#D97706' : '#B45309'}
            />
          </View>
          <View style={s.trophyBannerTextCol}>
            <Text style={[s.trophyHeroTitle, isMobile && { fontSize: 15 }, compact && { fontSize: 14 }]}>
              {trophy.title}
            </Text>
            <View style={s.progressionRibbon}>
              <Text style={s.progressionRibbonText}>TOURNAMENT PROGRESSION</Text>
            </View>
          </View>
        </View>

        {trophy.unlocked && trophy.champion ? (
          <TouchableOpacity
            onPress={() => openTeamProfile(trophy.champion?.id)}
            style={s.championUnlockedBox}
            activeOpacity={0.85}
          >
            <TeamCrest logoUrl={trophy.champion.logo_url} name={trophy.champion.name} size={26} tint="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={s.championUnlockedName} numberOfLines={1}>
                🏆 {trophy.champion.name}
              </Text>
              <Text style={s.championUnlockedSub} numberOfLines={1}>
                {trophy.finalResult}
                {trophy.champion.winning_score ? ` • ${trophy.champion.winning_score}` : ''}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </Animated.View>
    );
  };

  const renderGrandFinalBox = () => {
    const gf = data?.grandFinal;
    if (!gf) return null;
    const isLive = gf.status === 'LIVE' || gf.status === 'INNINGS_BREAK';
    const isDone = gf.status === 'COMPLETED';

    return (
      <View style={[s.stageContainer, webCardShadow, { borderColor: STAGE_COLORS.grandFinal, backgroundColor: '#FFFBEB' }]}>
        {/* Stage Header Row */}
        <View style={s.stageBoxHeader}>
          <View style={[s.stageBoxTitlePill, { backgroundColor: '#FEF3C7', borderColor: STAGE_COLORS.grandFinal }]}>
            <MaterialCommunityIcons name="crown" size={13} color="#B45309" />
            <Text style={[s.stageBoxTitleText, { color: '#92400E' }]}>STAGE 4 • GRAND FINAL</Text>
          </View>
          <View style={[s.stageBoxCountPill, isLive ? { backgroundColor: '#DC2626', borderColor: '#B91C1C' } : isDone ? { backgroundColor: '#15803D', borderColor: '#166534' } : { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
            <Ionicons name={isLive ? 'radio' : isDone ? 'checkmark-circle' : 'time-outline'} size={11} color={isLive || isDone ? '#FFFFFF' : '#92400E'} />
            <Text style={[s.stageBoxCountText, { color: isLive || isDone ? '#FFFFFF' : '#92400E' }]}>
              {isLive ? 'LIVE' : gf.status || 'UPCOMING'}
            </Text>
          </View>
        </View>

        {/* Horizontal Match Bar */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => openMatchScorecard(gf.id)}
          disabled={!gf.id || Boolean(previewData)}
          style={[s.grandFinalMatchBar, isSmallMobile && { flexDirection: 'column', gap: 6 }]}
        >
          <TouchableOpacity
            onPress={() => openTeamProfile(gf.teamA?.id)}
            disabled={!gf.teamA?.id || Boolean(previewData)}
            style={s.gfTeamPill}
          >
            <TeamCrest logoUrl={gf.teamA?.logo_url} name={gf.teamA?.name} size={24} tint="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={s.gfTeamName} numberOfLines={1}>{gf.teamA?.name || 'Semi-Final 1 Winner'}</Text>
              {gf.score_a ? <Text style={s.gfScoreText}>{gf.score_a}</Text> : null}
            </View>
          </TouchableOpacity>

          <Text style={s.gfVsText}>VS</Text>

          <TouchableOpacity
            onPress={() => openTeamProfile(gf.teamB?.id)}
            disabled={!gf.teamB?.id || Boolean(previewData)}
            style={s.gfTeamPill}
          >
            <View style={{ flex: 1, alignItems: isSmallMobile ? 'flex-start' : 'flex-end' }}>
              <Text style={[s.gfTeamName, !isSmallMobile && { textAlign: 'right' }]} numberOfLines={1}>
                {gf.teamB?.name || 'Semi-Final 2 Winner'}
              </Text>
              {gf.score_b ? <Text style={s.gfScoreText}>{gf.score_b}</Text> : null}
            </View>
            <TeamCrest logoUrl={gf.teamB?.logo_url} name={gf.teamB?.name} size={24} tint="#D97706" />
          </TouchableOpacity>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSemiFinalsBox = () => {
    const semiFinals = data?.semiFinals || [];
    if (semiFinals.length === 0) return null;

    return (
      <View style={[s.stageContainer, webCardShadow, { borderColor: STAGE_COLORS.semiFinal, backgroundColor: '#FFF5F5' }]}>
        <View style={s.stageBoxHeader}>
          <View style={[s.stageBoxTitlePill, { backgroundColor: '#FEE2E2', borderColor: STAGE_COLORS.semiFinal }]}>
            <MaterialCommunityIcons name="trophy-outline" size={13} color="#B91C1C" />
            <Text style={[s.stageBoxTitleText, { color: '#991B1B' }]}>STAGE 3 • SEMI FINALS</Text>
          </View>
          <View style={[s.stageBoxCountPill, { backgroundColor: '#FEE2E2', borderColor: STAGE_COLORS.semiFinal }]}>
            <Ionicons name="calendar-outline" size={11} color="#991B1B" />
            <Text style={[s.stageBoxCountText, { color: '#991B1B' }]}>{semiFinals.length} MATCHES</Text>
          </View>
        </View>

        <View style={[s.twoColRow, isMobile && { flexDirection: 'column' }]}>
          {semiFinals.map((sf, idx) => (
            <TouchableOpacity
              key={sf.id || `sf-${idx}`}
              activeOpacity={0.88}
              onPress={() => openMatchScorecard(sf.id)}
              disabled={!sf.id || Boolean(previewData)}
              style={s.sfMiniCard}
            >
              <Text style={s.sfMiniTitle}>Semi Final {idx + 1}</Text>

              <View style={s.sfTeamRow}>
                <TeamCrest logoUrl={sf.teamA?.logo_url} name={sf.teamA?.name} size={20} tint="#DC2626" />
                <Text style={s.sfTeamName} numberOfLines={1}>{sf.teamA?.name || 'TBD'}</Text>
                {sf.score_a ? <Text style={s.sfScore}>{sf.score_a}</Text> : null}
              </View>

              <View style={s.sfTeamRow}>
                <TeamCrest logoUrl={sf.teamB?.logo_url} name={sf.teamB?.name} size={20} tint="#EA580C" />
                <Text style={s.sfTeamName} numberOfLines={1}>{sf.teamB?.name || 'TBD'}</Text>
                {sf.score_b ? <Text style={s.sfScore}>{sf.score_b}</Text> : null}
              </View>

              <View style={s.sfFooterRow}>
                <Text style={s.sfFooterMeta} numberOfLines={1}>
                  📅 {sf.match_date || 'TBD'}  •  📍 {sf.venue || 'CFVD Ground'}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const renderSuperLeagueBox = () => {
    const superGroups = data?.superLeague || [];
    if (superGroups.length === 0) return null;

    return (
      <View style={[s.stageContainer, webCardShadow, { borderColor: STAGE_COLORS.superLeague, backgroundColor: '#FFF7ED' }]}>
        <View style={s.stageBoxHeader}>
          <View style={[s.stageBoxTitlePill, { backgroundColor: '#FFEDD5', borderColor: STAGE_COLORS.superLeague }]}>
            <MaterialCommunityIcons name="shield-star-outline" size={13} color="#C2410C" />
            <Text style={[s.stageBoxTitleText, { color: '#9A3412' }]}>STAGE 2 • SUPER LEAGUE</Text>
          </View>
          <View style={[s.stageBoxCountPill, { backgroundColor: '#FFEDD5', borderColor: STAGE_COLORS.superLeague }]}>
            <Ionicons name="people-outline" size={11} color="#9A3412" />
            <Text style={[s.stageBoxCountText, { color: '#9A3412' }]}>{superGroups.length} GROUPS</Text>
          </View>
        </View>

        <View style={s.compactGrid}>
          {superGroups.map((sg) => (
            <TouchableOpacity
              key={sg.key}
              activeOpacity={0.86}
              onPress={() =>
                setDetailModal({
                  title: `${sg.name} — Super League`,
                  subtitle: `Qualifiers from ${sg.sourceGroups.map((g) => g.replace('GROUP_', 'Group ')).join(' & ')}`,
                  accent: STAGE_COLORS.superLeague,
                  teams: sg.standings.map((st) => ({ ...st, badge: st.isWinner ? 'WINNER' : undefined })),
                  matches: sg.matches
                })
              }
              style={[
                s.compactNodeCard,
                {
                  borderColor: '#FDBA74',
                  flexBasis: isMobile ? '48%' : '23.5%',
                  minWidth: isMobile ? '46%' : 150
                }
              ]}
            >
              <View style={s.compactNodeTop}>
                <TeamCrest name={sg.name} size={22} tint="#EA580C" />
                <Text style={s.compactNodeTitle} numberOfLines={1}>{sg.name}</Text>
              </View>
              <Text style={s.compactNodeSub} numberOfLines={1}>
                {sg.winner ? `🏆 ${sg.winner.name}` : sg.standings.length > 0 ? `${sg.standings.length} Teams` : 'View Details →'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const renderGroupStageBox = () => {
    const groups = data?.groupStage || [];
    const totalTeams = groups.reduce((acc, g) => acc + (g.teams?.length || 0), 0);

    return (
      <View style={[s.stageContainer, webCardShadow, { borderColor: STAGE_COLORS.groupStage, backgroundColor: '#FEFCE8' }]}>
        <View style={s.stageBoxHeader}>
          <View style={[s.stageBoxTitlePill, { backgroundColor: '#FEF9C3', borderColor: STAGE_COLORS.groupStage }]}>
            <MaterialCommunityIcons name="trophy-variant-outline" size={13} color="#A16207" />
            <Text style={[s.stageBoxTitleText, { color: '#854D0E' }]}>STAGE 1 • GROUP STAGE</Text>
          </View>
          <View style={[s.stageBoxCountPill, { backgroundColor: '#FEF9C3', borderColor: STAGE_COLORS.groupStage }]}>
            <Ionicons name="people-outline" size={11} color="#854D0E" />
            <Text style={[s.stageBoxCountText, { color: '#854D0E' }]}>
              {groups.length} GROUPS{totalTeams > 0 ? ` • ${totalTeams} TEAMS` : ''}
            </Text>
          </View>
        </View>

        {groups.length === 0 ? (
          <Text style={s.awaitingText}>No group allocations published for this tournament yet.</Text>
        ) : (
          <View style={s.compactGrid}>
            {groups.map((grp) => (
              <TouchableOpacity
                key={grp.key}
                activeOpacity={0.86}
                onPress={() =>
                  setDetailModal({
                    title: `${grp.name} — Teams & Standings`,
                    subtitle: `${grp.teams.length} District Teams • Top 2 Qualify`,
                    accent: STAGE_COLORS.groupStage,
                    teams: grp.teams.map((t) => ({ ...t, badge: t.qualified ? 'Q' : undefined })),
                    matches: grp.matches
                  })
                }
                style={[
                  s.compactNodeCard,
                  {
                    borderColor: '#FDE047',
                    flexBasis: isMobile ? '48%' : groups.length <= 4 ? '23.5%' : '18.6%',
                    minWidth: isMobile ? '46%' : 140
                  }
                ]}
              >
                <View style={s.compactNodeTop}>
                  <Ionicons name="stats-chart" size={16} color="#CA8A04" />
                  <Text style={s.compactNodeTitle} numberOfLines={1}>{grp.name}</Text>
                </View>
                <Text style={s.compactNodeSub} numberOfLines={1}>
                  {grp.teams.length} Teams • View Teams →
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  const renderTreeBody = () => {
    if (!data || !data.tournament) return null;
    const groups = data.groupStage || [];
    const totalTeams = groups.reduce((acc, g) => acc + (g.teams?.length || 0), 0);
    const connHeight = compact ? 18 : 24;

    return (
      <View style={s.treeRoot}>
        {/* TOP TROPHY BANNER */}
        {renderTrophyBanner()}

        <BracketConnector
          color={STAGE_COLORS.trophy}
          splitBottom={false}
          height={compact ? 14 : 18}
          active={Boolean(data.trophy?.unlocked)}
        />

        {/* STAGE 4: GRAND FINAL */}
        {renderGrandFinalBox()}

        <BracketConnector
          color={STAGE_COLORS.grandFinal}
          splitBottom
          height={connHeight}
          active={Boolean((data.semiFinals || []).some((sf) => sf.winner_id))}
        />

        {/* STAGE 3: SEMI FINALS */}
        {renderSemiFinalsBox()}

        <BracketConnector
          color={STAGE_COLORS.semiFinal}
          splitBottom
          height={connHeight}
          active={Boolean((data.superLeague || []).some((sg) => sg.winner))}
        />

        {/* STAGE 2: SUPER LEAGUE */}
        {renderSuperLeagueBox()}

        <BracketConnector
          color={STAGE_COLORS.superLeague}
          splitBottom
          height={connHeight}
          active={Boolean(groups.some((g) => g.teams.some((t) => t.qualified)))}
        />

        {/* STAGE 1: GROUP STAGE */}
        {renderGroupStageBox()}

        {/* CURRENT STAGE STATUS FOOTER PILL */}
        <View style={s.footerStatusWrap}>
          <View style={s.footerStatusPill}>
            <Ionicons name="information-circle-outline" size={14} color="#B91C1C" />
            <Text style={s.footerStatusText}>
              Tournament is currently in <Text style={{ fontWeight: '900', color: '#B45309' }}>{getCurrentStageLabel()}</Text>
              {totalTeams > 0 ? ` (${totalTeams} Teams)` : ''}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={[s.sectionWrap, compact && { paddingVertical: 12, paddingHorizontal: 8, borderRadius: 14 }]}>
      <View style={s.stadiumBg}>
        {/* Tournament Selector Header (hidden in wizard preview) */}
        {!previewData && (
          <View style={[s.headerBlock, compact && { marginBottom: 8 }]}>
            <View style={s.kickerBadge}>
              <MaterialCommunityIcons name="tournament" size={13} color="#DC2626" />
              <Text style={s.kickerText}>CFVD CHAMPIONSHIP ROADMAP</Text>
            </View>
            {data?.tournaments && data.tournaments.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tourSelectorRow}>
                {data.tournaments.map((t) => {
                  const active = t.id === (selectedTournamentId || data.tournament?.id);
                  return (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => {
                        setSelectedTournamentId(t.id);
                        loadRoadmap(t.id);
                      }}
                      style={[s.tourPill, active && s.tourPillActive]}
                    >
                      <Text style={[s.tourPillText, active && s.tourPillTextActive]}>
                        {t.short_name || t.name} ({t.season})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        )}

        {loading ? (
          <View style={s.stateBox}>
            <ActivityIndicator size="large" color="#DC2626" />
            <Text style={s.stateText}>Loading live tournament tree...</Text>
          </View>
        ) : error ? (
          <View style={s.stateBox}>
            <Text style={[s.stateText, { color: '#B91C1C' }]}>{error}</Text>
            <TouchableOpacity onPress={() => loadRoadmap(selectedTournamentId)} style={s.retryBtn}>
              <Text style={s.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : !data?.tournament ? (
          <View style={s.stateBox}>
            <Text style={s.stateText}>No tournaments published yet. Check back soon.</Text>
          </View>
        ) : (
          renderTreeBody()
        )}
      </View>

      {/* Group / Super League Standings & Teams Modal */}
      <Modal visible={Boolean(detailModal)} transparent animationType="fade" onRequestClose={() => setDetailModal(null)}>
        <View style={s.modalBackdrop}>
          <View style={[s.modalCard, { borderColor: detailModal?.accent || '#F59E0B' }]}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[s.modalTitle, { color: '#B91C1C' }]} numberOfLines={2}>
                  {detailModal?.title}
                </Text>
                {detailModal?.subtitle ? (
                  <Text style={s.modalSubtitle}>{detailModal.subtitle}</Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => setDetailModal(null)} style={s.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator>
              <View style={s.modalTableHead}>
                <Text style={[s.modalColHead, { flex: 1 }]}>Team</Text>
                <Text style={[s.modalColHead, { width: 26, textAlign: 'center' }]}>P</Text>
                <Text style={[s.modalColHead, { width: 26, textAlign: 'center' }]}>W</Text>
                <Text style={[s.modalColHead, { width: 26, textAlign: 'center' }]}>L</Text>
                <Text style={[s.modalColHead, { width: 32, textAlign: 'center' }]}>Pts</Text>
                <Text style={[s.modalColHead, { width: 46, textAlign: 'right' }]}>NRR</Text>
              </View>

              {!detailModal?.teams || detailModal.teams.length === 0 ? (
                <Text style={s.awaitingText}>Awaiting qualified teams for this stage.</Text>
              ) : (
                detailModal.teams.map((tm, idx) => (
                  <TouchableOpacity
                    key={tm.team_id}
                    onPress={() => {
                      setDetailModal(null);
                      openTeamProfile(tm.team_id);
                    }}
                    style={[s.miniTeamRow, tm.badge ? s.qualifiedRow : null]}
                  >
                    <View style={[s.teamNameWrap, { flex: 1 }]}>
                      <Text style={s.rankNum}>{idx + 1}.</Text>
                      <TeamCrest logoUrl={tm.logo_url} name={tm.team_name} size={20} tint={detailModal.accent} />
                      <Text style={s.miniTeamName} numberOfLines={1}>{tm.team_name}</Text>
                      {tm.badge ? (
                        <View style={s.qualBadge}><Text style={s.qualBadgeText}>{tm.badge}</Text></View>
                      ) : null}
                    </View>
                    <Text style={[s.miniCell, { width: 26 }]}>{tm.played}</Text>
                    <Text style={[s.miniCell, { width: 26 }]}>{tm.won}</Text>
                    <Text style={[s.miniCell, { width: 26 }]}>{tm.lost}</Text>
                    <Text style={[s.miniCellBold, { width: 32 }]}>{tm.points}</Text>
                    <Text style={[s.miniCell, { width: 46, textAlign: 'right', color: tm.nrr >= 0 ? '#15803D' : '#DC2626' }]}>
                      {tm.nrr >= 0 ? '+' : ''}{Number(tm.nrr).toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                ))
              )}

              <Text style={[s.modalSubHead, { marginTop: 14 }]}>Fixtures &amp; Match Results</Text>
              {!detailModal?.matches || detailModal.matches.length === 0 ? (
                <Text style={s.awaitingText}>No fixtures scheduled in this group yet.</Text>
              ) : (
                detailModal.matches.map((m) => (
                  <TouchableOpacity
                    key={m.id || `${m.teamA.name}-${m.teamB.name}`}
                    onPress={() => {
                      if (m.id) {
                        setDetailModal(null);
                        openMatchScorecard(m.id);
                      }
                    }}
                    style={s.modalMatchRow}
                  >
                    <Text style={s.modalMatchTeams}>
                      {m.teamA.name} {m.score_a ? `(${m.score_a})` : ''} vs {m.teamB.name} {m.score_b ? `(${m.score_b})` : ''}
                    </Text>
                    <Text style={s.modalMatchMeta}>
                      {m.status} • {m.match_date || 'TBA'} • {m.venue || 'CFVD Ground'}
                    </Text>
                    {m.result_summary ? (
                      <Text style={{ color: '#B45309', fontSize: 11.5, fontWeight: '800', marginTop: 2 }}>{m.result_summary}</Text>
                    ) : null}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const s = StyleSheet.create({
  sectionWrap: {
    width: '100%',
    backgroundColor: '#FFFDF5',
    paddingVertical: 20,
    paddingHorizontal: 12,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#F59E0B'
  },
  stadiumBg: {
    maxWidth: 1020,
    width: '100%',
    alignSelf: 'center'
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 12
  },
  kickerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999
  },
  kickerText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#B91C1C',
    letterSpacing: 0.8
  },
  tourSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 4
  },
  tourPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B'
  },
  tourPillActive: {
    backgroundColor: '#DC2626',
    borderColor: '#B91C1C'
  },
  tourPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#92400E'
  },
  tourPillTextActive: {
    color: '#FEF9C3'
  },
  treeRoot: {
    width: '100%',
    alignItems: 'center'
  },
  // Trophy Banner (Top)
  trophyBanner: {
    width: '100%',
    maxWidth: 680,
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: '#D97706',
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center'
  },
  trophyBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12
  },
  trophyWreathOrb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    borderColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center'
  },
  trophyBannerTextCol: {
    alignItems: 'flex-start',
    flexShrink: 1
  },
  trophyHeroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.4
  },
  progressionRibbon: {
    marginTop: 4,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 6
  },
  progressionRibbonText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.8
  },
  championUnlockedBox: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    width: '100%',
    maxWidth: 420
  },
  championUnlockedName: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#B91C1C'
  },
  championUnlockedSub: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700'
  },
  // Tiered Stage Containers (Image 1 Layout)
  stageContainer: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1.8,
    borderBottomWidth: 3.5,
    padding: 10,
    gap: 8
  },
  stageBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6
  },
  stageBoxTitlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1.2
  },
  stageBoxTitleText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6
  },
  stageBoxCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1.2
  },
  stageBoxCountText: {
    fontSize: 10,
    fontWeight: '900'
  },
  // Grand Final Horizontal Bar
  grandFinalMatchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 8
  },
  gfTeamPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFDF5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  gfTeamName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A'
  },
  gfScoreText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#B91C1C'
  },
  gfVsText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#D97706',
    paddingHorizontal: 4
  },
  // Semi-Finals 2-Col Row
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%'
  },
  sfMiniCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 9,
    gap: 5
  },
  sfMiniTitle: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#991B1B',
    textAlign: 'center',
    marginBottom: 2
  },
  sfTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFDF5',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FEF3C7'
  },
  sfTeamName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A'
  },
  sfScore: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#B91C1C'
  },
  sfFooterRow: {
    borderTopWidth: 1,
    borderTopColor: '#FEE2E2',
    paddingTop: 4,
    alignItems: 'center'
  },
  sfFooterMeta: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600'
  },
  // Compact Grid for Super League & Group Stage
  compactGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    width: '100%'
  },
  compactNodeCard: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 3
  },
  compactNodeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  },
  compactNodeTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#0F172A',
    flexShrink: 1
  },
  compactNodeSub: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309'
  },
  // Footer Status Pill
  footerStatusWrap: {
    marginTop: 10,
    alignItems: 'center'
  },
  footerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999
  },
  footerStatusText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155'
  },
  // States & Modal
  stateBox: {
    padding: 28,
    alignItems: 'center',
    gap: 10
  },
  stateText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '700',
    textAlign: 'center'
  },
  retryBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8
  },
  retryBtnText: {
    color: '#FEF9C3',
    fontWeight: '800',
    fontSize: 12.5
  },
  awaitingText: {
    fontSize: 11.5,
    color: '#64748B',
    fontStyle: 'italic',
    paddingVertical: 6,
    textAlign: 'center'
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 600,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '900'
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2
  },
  modalCloseBtn: {
    backgroundColor: '#DC2626',
    padding: 6,
    borderRadius: 8
  },
  modalTableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingBottom: 5,
    borderBottomWidth: 1.5,
    borderBottomColor: '#FEF3C7',
    marginBottom: 4
  },
  modalColHead: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#92400E'
  },
  modalSubHead: {
    fontSize: 12,
    fontWeight: '900',
    color: '#B45309',
    textTransform: 'uppercase',
    marginBottom: 6
  },
  miniTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 6
  },
  qualifiedRow: {
    backgroundColor: '#FEF9C3',
    borderLeftWidth: 3,
    borderLeftColor: '#DC2626'
  },
  teamNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 6
  },
  rankNum: {
    fontSize: 11,
    fontWeight: '900',
    color: '#64748B',
    width: 18
  },
  miniTeamName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1
  },
  qualBadge: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4
  },
  qualBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#FEF9C3'
  },
  miniCell: {
    fontSize: 11.5,
    color: '#334155',
    textAlign: 'center'
  },
  miniCellBold: {
    fontSize: 12,
    fontWeight: '900',
    color: '#B91C1C',
    textAlign: 'center'
  },
  modalMatchRow: {
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FDE68A'
  },
  modalMatchTeams: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A'
  },
  modalMatchMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2
  }
});

export default ChampionshipTreeRoadmap;
