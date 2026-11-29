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

// Wide Bright White + Yellow + Crimson Red Sports Palette (No Dark Theme)
const STAGE_COLORS = {
  trophy: '#D97706',
  grandFinal: '#B91C1C',
  semiFinal: '#DC2626',
  superLeague: '#EA580C',
  groupStage: '#CA8A04'
};

const TeamCrest: React.FC<{ logoUrl?: string; name?: string; size?: number }> = ({ logoUrl, name, size = 24 }) => {
  const resolved = logoUrl ? resolveImageUrl(logoUrl) : '';
  if (resolved) {
    return (
      <Image
        source={{ uri: resolved }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B' }}
        resizeMode="cover"
      />
    );
  }
  const initials = String(name || 'T').trim().slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FEF3C7', borderWidth: 1.2, borderColor: '#DC2626', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: Math.max(9, size * 0.4), fontWeight: '900', color: '#991B1B' }}>{initials}</Text>
    </View>
  );
};

/**
 * Improved SVG Tree Connector between tiers (Desktop & Tablet)
 * Supports explicit Group-to-Super-League multi-branch mapping when bottomCount > topCount.
 */
const TreeConnectorLayer: React.FC<{
  topCount: number;
  bottomCount: number;
  strokeColor: string;
  active?: boolean;
  height?: number;
  groupToSuper?: boolean;
}> = ({ topCount, bottomCount, strokeColor, active = false, height = 48, groupToSuper = false }) => {
  const w = 1000;
  const safeTop = Math.max(1, topCount);
  const safeBot = Math.max(1, bottomCount);
  const topXs = Array.from({ length: safeTop }, (_, i) => ((i + 0.5) / safeTop) * w);
  const botXs = Array.from({ length: safeBot }, (_, i) => ((i + 0.5) / safeBot) * w);

  const paths: string[] = [];
  const midY = height * 0.5;

  if (groupToSuper && safeTop === 4 && safeBot >= 2) {
    // Connect each Group card cleanly to its Super League branches
    botXs.forEach((bx, bIdx) => {
      const targets = safeBot === 6
        ? (bIdx === 0 ? [0] : bIdx === 1 ? [0, 1] : bIdx === 2 ? [1] : bIdx === 3 ? [2] : bIdx === 4 ? [2, 3] : [3])
        : [Math.min(safeTop - 1, Math.floor((bIdx / safeBot) * safeTop))];
      targets.forEach((tIdx) => {
        const tx = topXs[tIdx];
        paths.push(`M ${bx} ${height} C ${bx} ${midY}, ${tx} ${midY}, ${tx} 0`);
      });
    });
  } else {
    botXs.forEach((bx, bIdx) => {
      const tIdx = Math.min(safeTop - 1, Math.floor((bIdx / safeBot) * safeTop));
      const tx = topXs[tIdx];
      paths.push(`M ${bx} ${height} C ${bx} ${midY}, ${tx} ${midY}, ${tx} 0`);
    });
  }

  return (
    <View style={{ width: '100%', height, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        {paths.map((d, idx) => (
          <Path
            key={idx}
            d={d}
            stroke={strokeColor}
            strokeOpacity={active ? 0.95 : 0.65}
            strokeWidth={active ? 3.2 : 2.4}
            fill="none"
          />
        ))}
        {topXs.map((tx, i) => (
          <Circle key={`t-${i}`} cx={tx} cy={3.5} r={4} fill={strokeColor} />
        ))}
        {botXs.map((bx, i) => (
          <Circle key={`b-${i}`} cx={bx} cy={height - 3.5} r={4} fill={strokeColor} />
        ))}
      </Svg>
    </View>
  );
};

const MobileVerticalConnector: React.FC<{ color: string; label?: string }> = ({ color, label }) => (
  <View style={{ alignItems: 'center', paddingVertical: 4 }} pointerEvents="none">
    <View style={{ width: 2.5, height: 12, backgroundColor: color, opacity: 0.75 }} />
    {label ? (
      <View style={{ paddingHorizontal: 12, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: color }}>
        <Text style={{ fontSize: 10, fontWeight: '900', color }}>{label}</Text>
      </View>
    ) : null}
    <View style={{ width: 2.5, height: 12, backgroundColor: color, opacity: 0.75 }} />
  </View>
);

export const ChampionshipTreeRoadmap: React.FC<{
  previewData?: RoadmapResponse | null;
  compact?: boolean;
}> = ({ previewData = null, compact = false }) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1180;

  const [fetchedData, setFetchedData] = useState<RoadmapResponse | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(!previewData);
  const [error, setError] = useState<string>('');
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const data = previewData || fetchedData;

  const [detailModal, setDetailModal] = useState<{
    title: string;
    accent: string;
    teams: Array<{ team_id: string; team_name: string; logo_url?: string; played: number; won: number; lost: number; points: number; nrr: number; badge?: string }>;
    matches: MatchNode[];
  } | null>(null);

  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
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

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const web3DCardStyle = Platform.OS === 'web'
    ? ({
        transform: [{ perspective: 1000 }],
        boxShadow: '0 10px 24px rgba(180, 83, 9, 0.14), 0 4px 10px rgba(220, 38, 38, 0.08)'
      } as any)
    : {};

  const renderMatchCard = (m: MatchNode, accentColor: string, isGrandFinal = false) => {
    const isLive = m.status === 'LIVE' || m.status === 'INNINGS_BREAK';
    const isDone = m.status === 'COMPLETED';
    return (
      <TouchableOpacity
        key={m.id || m.label}
        activeOpacity={0.88}
        onPress={() => openMatchScorecard(m.id)}
        disabled={!m.id || Boolean(previewData)}
        style={[
          s.matchCard,
          web3DCardStyle,
          {
            borderColor: accentColor,
            borderBottomColor: accentColor,
            padding: isGrandFinal ? (compact ? 12 : 16) : (compact ? 10 : 12),
            backgroundColor: isGrandFinal ? '#FFFBEB' : '#FFFFFF'
          }
        ]}
      >
        <View style={s.matchCardHeader}>
          <Text style={[s.matchStageTag, { color: accentColor }]}>{m.label || 'KNOCKOUT'}</Text>
          <View style={[s.statusPill, isLive ? s.statusLive : isDone ? s.statusDone : s.statusUpcoming]}>
            <Text style={s.statusPillText}>{isLive ? '● LIVE' : m.status || 'UPCOMING'}</Text>
          </View>
        </View>

        {/* Team A */}
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={!m.teamA?.id || Boolean(previewData)}
          onPress={() => openTeamProfile(m.teamA?.id)}
          style={[s.matchTeamRow, m.winner_id && m.winner_id === m.teamA?.id && s.winnerHighlightRow]}
        >
          <View style={s.teamNameWrap}>
            <TeamCrest logoUrl={m.teamA?.logo_url} name={m.teamA?.name} size={isGrandFinal ? 28 : 22} />
            <View style={{ flex: 1 }}>
              <Text style={[s.matchTeamName, isGrandFinal && { fontSize: 15 }]} numberOfLines={1}>
                {m.teamA?.name || 'TBD'}
              </Text>
              {isGrandFinal && m.teamA?.captain_name ? (
                <Text style={s.captainText} numberOfLines={1}>Capt: {m.teamA.captain_name}</Text>
              ) : null}
            </View>
          </View>
          <Text style={s.matchScoreText}>{m.score_a || '—'}</Text>
        </TouchableOpacity>

        <View style={s.vsDivider}>
          <View style={s.vsLine} />
          <Text style={[s.vsText, { color: accentColor }]}>VS</Text>
          <View style={s.vsLine} />
        </View>

        {/* Team B */}
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={!m.teamB?.id || Boolean(previewData)}
          onPress={() => openTeamProfile(m.teamB?.id)}
          style={[s.matchTeamRow, m.winner_id && m.winner_id === m.teamB?.id && s.winnerHighlightRow]}
        >
          <View style={s.teamNameWrap}>
            <TeamCrest logoUrl={m.teamB?.logo_url} name={m.teamB?.name} size={isGrandFinal ? 28 : 22} />
            <View style={{ flex: 1 }}>
              <Text style={[s.matchTeamName, isGrandFinal && { fontSize: 15 }]} numberOfLines={1}>
                {m.teamB?.name || 'TBD'}
              </Text>
              {isGrandFinal && m.teamB?.captain_name ? (
                <Text style={s.captainText} numberOfLines={1}>Capt: {m.teamB.captain_name}</Text>
              ) : null}
            </View>
          </View>
          <Text style={s.matchScoreText}>{m.score_b || '—'}</Text>
        </TouchableOpacity>

        <View style={s.matchFooter}>
          <Text style={s.matchMetaText} numberOfLines={1}>
            {m.match_date ? `📅 ${m.match_date}` : '📅 Date TBA'} • 📍 {m.venue || 'CFVD Ground'}
          </Text>
          {m.result_summary ? (
            <Text style={[s.matchResultText, { color: accentColor }]} numberOfLines={2}>
              {m.winner_name ? `🏆 ${m.winner_name} — ` : ''}{m.result_summary}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const renderTrophyStage = () => {
    const trophy = data?.trophy;
    if (!trophy) return null;
    const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.75] });

    return (
      <View style={s.trophyWrapper}>
        <Animated.View
          style={[
            s.trophyCard,
            web3DCardStyle,
            compact && { padding: 12, maxWidth: 380 },
            {
              borderColor: STAGE_COLORS.trophy,
              shadowOpacity: trophy.unlocked ? (glowOpacity as any) : 0.2
            }
          ]}
        >
          <View style={[s.trophyOrb, compact && { width: 52, height: 52, borderRadius: 26 }, { borderColor: STAGE_COLORS.trophy }]}>
            <MaterialCommunityIcons
              name="trophy-award"
              size={compact ? 30 : 42}
              color={trophy.unlocked ? '#D97706' : '#B45309'}
            />
          </View>
          <Text style={s.trophyKicker}>{trophy.title}</Text>

          {trophy.unlocked && trophy.champion ? (
            <View style={{ alignItems: 'center', marginTop: 8, gap: 5 }}>
              <TouchableOpacity
                onPress={() => openTeamProfile(trophy.champion?.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <TeamCrest logoUrl={trophy.champion.logo_url} name={trophy.champion.name} size={34} />
                <Text style={s.championName}>{trophy.champion.name}</Text>
              </TouchableOpacity>
              {trophy.champion.captain_name ? (
                <Text style={s.trophySubText}>Captain: {trophy.champion.captain_name}</Text>
              ) : null}
              {trophy.champion.winning_score ? (
                <Text style={s.trophyScoreBadge}>Winning Score: {trophy.champion.winning_score}</Text>
              ) : null}
              {trophy.runnerUp ? (
                <Text style={s.trophySubText}>Runner-Up: {trophy.runnerUp.name}</Text>
              ) : null}
              <Text style={s.trophyResultText}>{trophy.finalResult}</Text>
            </View>
          ) : (
            <View style={{ alignItems: 'center', marginTop: 4 }}>
              <Text style={s.trophyPendingTitle}>CHAMPIONSHIP TROPHY UPCOMING</Text>
              <Text style={s.trophySubText}>Official champion will be crowned upon Grand Final completion</Text>
            </View>
          )}
        </Animated.View>
      </View>
    );
  };

  const renderTreeBody = () => {
    if (!data || !data.tournament) return null;
    const groups = data.groupStage || [];
    const superGroups = data.superLeague || [];
    const semiFinals = data.semiFinals || [];
    const grandFinal = data.grandFinal;

    const treeContent = (
      <View style={{ width: isTablet ? 1040 : '100%', alignItems: 'stretch', gap: 2 }}>
        {/* STAGE 5: CHAMPION TROPHY (TOP) */}
        <View style={s.stageHeaderRow}>
          <View style={[s.stagePill, { borderColor: STAGE_COLORS.trophy, backgroundColor: '#FEF3C7' }]}>
            <Text style={[s.stagePillText, { color: '#92400E' }]}>STAGE 5 • CHAMPION TROPHY</Text>
          </View>
        </View>
        {renderTrophyStage()}

        {isMobile ? (
          <MobileVerticalConnector color={STAGE_COLORS.trophy} label="▲ CHAMPIONS" />
        ) : (
          <TreeConnectorLayer topCount={1} bottomCount={1} strokeColor={STAGE_COLORS.trophy} active={Boolean(data.trophy?.unlocked)} height={compact ? 26 : 36} />
        )}

        {/* STAGE 4: GRAND FINAL */}
        <View style={s.stageHeaderRow}>
          <View style={[s.stagePill, { borderColor: STAGE_COLORS.grandFinal, backgroundColor: '#FEE2E2' }]}>
            <Text style={[s.stagePillText, { color: '#991B1B' }]}>STAGE 4 • GRAND FINAL</Text>
          </View>
        </View>
        <View style={{ alignItems: 'center', width: '100%' }}>
          <View style={{ width: isMobile ? '100%' : 420 }}>
            {grandFinal ? renderMatchCard(grandFinal, STAGE_COLORS.grandFinal, true) : null}
          </View>
        </View>

        {isMobile ? (
          <MobileVerticalConnector color={STAGE_COLORS.grandFinal} label="▲ FINALISTS" />
        ) : (
          <TreeConnectorLayer
            topCount={1}
            bottomCount={2}
            strokeColor={STAGE_COLORS.grandFinal}
            active={Boolean(semiFinals.some((sf) => sf.winner_id))}
            height={compact ? 30 : 42}
          />
        )}

        {/* STAGE 3: SEMI-FINALS */}
        <View style={s.stageHeaderRow}>
          <View style={[s.stagePill, { borderColor: STAGE_COLORS.semiFinal, backgroundColor: '#FEE2E2' }]}>
            <Text style={[s.stagePillText, { color: '#991B1B' }]}>STAGE 3 • SEMI-FINALS</Text>
          </View>
        </View>
        <View style={[s.stageGrid, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
          {semiFinals.map((sf, idx) => (
            <View key={sf.id || `sf-${idx}`} style={{ flex: 1, maxWidth: isMobile ? '100%' : 420 }}>
              {renderMatchCard(sf, STAGE_COLORS.semiFinal)}
            </View>
          ))}
        </View>

        {isMobile ? (
          <MobileVerticalConnector color={STAGE_COLORS.semiFinal} label="▲ GROUP WINNERS" />
        ) : (
          <TreeConnectorLayer
            topCount={2}
            bottomCount={Math.max(1, superGroups.length)}
            strokeColor={STAGE_COLORS.semiFinal}
            active={Boolean(superGroups.some((sg) => sg.winner))}
            height={compact ? 30 : 44}
          />
        )}

        {/* STAGE 2: SUPER LEAGUE */}
        <View style={s.stageHeaderRow}>
          <View style={[s.stagePill, { borderColor: STAGE_COLORS.superLeague, backgroundColor: '#FFEDD5' }]}>
            <Text style={[s.stagePillText, { color: '#9A3412' }]}>STAGE 2 • SUPER LEAGUE</Text>
          </View>
        </View>
        <View style={[s.stageGrid, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
          {superGroups.map((sg) => {
            const expanded = Boolean(expandedKeys[sg.key]);
            return (
              <TouchableOpacity
                key={sg.key}
                activeOpacity={0.9}
                onPress={() => {
                  if (isMobile) toggleExpand(sg.key);
                  else {
                    setDetailModal({
                      title: `${sg.name} — Super League Standings & Fixtures`,
                      accent: STAGE_COLORS.superLeague,
                      teams: sg.standings.map((st) => ({ ...st, badge: st.isWinner ? 'WINNER' : undefined })),
                      matches: sg.matches
                    });
                  }
                }}
                style={[
                  s.branchCard,
                  web3DCardStyle,
                  { borderColor: STAGE_COLORS.superLeague, flex: isMobile ? undefined : 1, minWidth: isMobile ? '100%' : 210 }
                ]}
              >
                <View style={s.branchCardHead}>
                  <Text style={[s.branchTitle, { color: '#B45309' }]}>{sg.name}</Text>
                  <Text style={s.branchHint}>{isMobile ? (expanded ? '▲' : '▼') : 'View →'}</Text>
                </View>

                {sg.standings.length === 0 ? (
                  <Text style={s.awaitingText}>
                    Awaiting qualifiers from {sg.sourceGroups.map((g) => g.replace('GROUP_', 'Grp ')).join(' & ')}
                  </Text>
                ) : (
                  (isMobile && !expanded ? sg.standings.slice(0, 2) : sg.standings).map((st, idx) => (
                    <TouchableOpacity
                      key={st.team_id}
                      onPress={() => openTeamProfile(st.team_id)}
                      style={[s.miniTeamRow, st.isWinner && { backgroundColor: '#FEF3C7' }]}
                    >
                      <View style={s.teamNameWrap}>
                        <Text style={s.rankNum}>{idx + 1}</Text>
                        <TeamCrest logoUrl={st.logo_url} name={st.team_name} size={18} />
                        <Text style={s.miniTeamName} numberOfLines={1}>{st.team_name}</Text>
                      </View>
                      <Text style={s.miniStatText}>
                        {st.points}pt • {st.nrr >= 0 ? '+' : ''}{Number(st.nrr).toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  ))
                )}

                {isMobile && expanded ? (
                  <TouchableOpacity
                    onPress={() =>
                      setDetailModal({
                        title: `${sg.name} — Super League Standings & Fixtures`,
                        accent: STAGE_COLORS.superLeague,
                        teams: sg.standings.map((st) => ({ ...st, badge: st.isWinner ? 'WINNER' : undefined })),
                        matches: sg.matches
                      })
                    }
                    style={[s.mobileDetailBtn, { borderColor: STAGE_COLORS.superLeague }]}
                  >
                    <Text style={{ color: '#B45309', fontSize: 11, fontWeight: '800' }}>Open Fixtures &amp; Results</Text>
                  </TouchableOpacity>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {isMobile ? (
          <MobileVerticalConnector color={STAGE_COLORS.groupStage} label="▲ TOP 2 QUALIFY" />
        ) : (
          <TreeConnectorLayer
            topCount={Math.max(1, superGroups.length)}
            bottomCount={Math.max(1, groups.length)}
            strokeColor={STAGE_COLORS.groupStage}
            active={Boolean(groups.some((g) => g.teams.some((t) => t.qualified)))}
            height={compact ? 34 : 48}
            groupToSuper
          />
        )}

        {/* STAGE 1: GROUP STAGE (BOTTOM) */}
        <View style={s.stageHeaderRow}>
          <View style={[s.stagePill, { borderColor: STAGE_COLORS.groupStage, backgroundColor: '#FEF9C3' }]}>
            <Text style={[s.stagePillText, { color: '#92400E' }]}>STAGE 1 • GROUP STAGE ({groups.length} GROUPS)</Text>
          </View>
        </View>

        {groups.length === 0 ? (
          <View style={[s.branchCard, web3DCardStyle, { borderColor: STAGE_COLORS.groupStage, alignItems: 'center', padding: 18 }]}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#92400E' }}>
              No group allocations published for this tournament yet.
            </Text>
            <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 4, textAlign: 'center' }}>
              Once teams are assigned to groups in Tournament Management, all Group A–F tables and qualification paths will appear here automatically.
            </Text>
          </View>
        ) : (
          <View style={[s.groupGrid, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
            {groups.map((grp) => {
              const expanded = Boolean(expandedKeys[grp.key]);
              const visibleTeams = isMobile && !expanded ? grp.teams.slice(0, 3) : (compact ? grp.teams.slice(0, 4) : grp.teams);
              return (
                <TouchableOpacity
                  key={grp.key}
                  activeOpacity={0.9}
                  onPress={() => {
                    if (isMobile) toggleExpand(grp.key);
                    else {
                      setDetailModal({
                        title: `${grp.name} — Standings & Fixtures`,
                        accent: STAGE_COLORS.groupStage,
                        teams: grp.teams.map((t) => ({ ...t, badge: t.qualified ? 'Q' : undefined })),
                        matches: grp.matches
                      });
                    }
                  }}
                  style={[
                    s.groupCard,
                    web3DCardStyle,
                    {
                      borderColor: STAGE_COLORS.groupStage,
                      flexBasis: isMobile ? '100%' : (groups.length <= 2 ? '48%' : '31.5%'),
                      minWidth: isMobile ? '100%' : 240
                    }
                  ]}
                >
                  <View style={s.branchCardHead}>
                    <Text style={[s.branchTitle, { color: '#B91C1C' }]}>{grp.name} ({grp.teams.length})</Text>
                    <Text style={s.branchHint}>{isMobile ? (expanded ? '▲' : '▼') : 'Standings →'}</Text>
                  </View>

                  <View style={s.miniHeaderRow}>
                    <Text style={[s.miniHeaderCol, { flex: 1 }]}>Team</Text>
                    <Text style={[s.miniHeaderCol, { width: 22, textAlign: 'center' }]}>P</Text>
                    <Text style={[s.miniHeaderCol, { width: 22, textAlign: 'center' }]}>W</Text>
                    <Text style={[s.miniHeaderCol, { width: 22, textAlign: 'center' }]}>L</Text>
                    <Text style={[s.miniHeaderCol, { width: 28, textAlign: 'center' }]}>Pts</Text>
                    <Text style={[s.miniHeaderCol, { width: 44, textAlign: 'right' }]}>NRR</Text>
                  </View>

                  {visibleTeams.map((tm, rIdx) => (
                    <TouchableOpacity
                      key={tm.team_id}
                      onPress={() => openTeamProfile(tm.team_id)}
                      style={[s.miniTeamRow, tm.qualified && s.qualifiedRow]}
                    >
                      <View style={[s.teamNameWrap, { flex: 1 }]}>
                        <Text style={s.rankNum}>{rIdx + 1}</Text>
                        <TeamCrest logoUrl={tm.logo_url} name={tm.team_name} size={18} />
                        <Text style={s.miniTeamName} numberOfLines={1}>{tm.team_name}</Text>
                        {tm.qualified ? (
                          <View style={s.qualBadge}><Text style={s.qualBadgeText}>Q</Text></View>
                        ) : null}
                      </View>
                      <Text style={[s.miniCell, { width: 22 }]}>{tm.played}</Text>
                      <Text style={[s.miniCell, { width: 22 }]}>{tm.won}</Text>
                      <Text style={[s.miniCell, { width: 22 }]}>{tm.lost}</Text>
                      <Text style={[s.miniCellBold, { width: 28 }]}>{tm.points}</Text>
                      <Text style={[s.miniCell, { width: 44, textAlign: 'right', color: tm.nrr >= 0 ? '#15803d' : '#dc2626' }]}>
                        {tm.nrr >= 0 ? '+' : ''}{Number(tm.nrr).toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  {isMobile && grp.teams.length > 3 ? (
                    <TouchableOpacity
                      onPress={() =>
                        setDetailModal({
                          title: `${grp.name} — Standings & Fixtures`,
                          accent: STAGE_COLORS.groupStage,
                          teams: grp.teams.map((t) => ({ ...t, badge: t.qualified ? 'Q' : undefined })),
                          matches: grp.matches
                        })
                      }
                      style={[s.mobileDetailBtn, { borderColor: STAGE_COLORS.groupStage }]}
                    >
                      <Text style={{ color: '#B45309', fontSize: 11, fontWeight: '800' }}>
                        {expanded ? 'Open Full Fixtures & Results' : `Show All ${grp.teams.length} Teams & Fixtures`}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );

    if (isTablet) {
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ paddingBottom: 10 }}>
          {treeContent}
        </ScrollView>
      );
    }
    return treeContent;
  };

  return (
    <View style={[s.sectionWrap, compact && { paddingVertical: 14, paddingHorizontal: 10, borderRadius: 14 }]}>
      <View style={s.stadiumBg}>
        {/* Header & Tournament Switcher */}
        <View style={[s.headerBlock, compact && { marginBottom: 12 }]}>
          <View style={s.kickerBadge}>
            <MaterialCommunityIcons name="tournament" size={14} color="#DC2626" />
            <Text style={s.kickerText}>IPL-STYLE 3D CHAMPIONSHIP ROADMAP</Text>
          </View>
          <Text style={[s.mainTitle, isMobile && { fontSize: 21 }, compact && { fontSize: 18 }]}>
            {previewData ? `${data?.tournament?.name || 'Tournament'} — Live Tree Preview` : 'CFVD Championship Progression Tree'}
          </Text>
          <Text style={s.mainSubtitle}>
            Live tournament tree growing from Group Stage to Super League, Semi-Finals, Grand Final &amp; Championship Trophy
          </Text>

          {!previewData && data?.tournaments && data.tournaments.length > 0 ? (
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

      {/* Group / Super League Standings & Fixtures Modal */}
      <Modal visible={Boolean(detailModal)} transparent animationType="fade" onRequestClose={() => setDetailModal(null)}>
        <View style={s.modalBackdrop}>
          <View style={[s.modalCard, { borderColor: detailModal?.accent || '#F59E0B' }]}>
            <View style={s.modalHeader}>
              <Text style={[s.modalTitle, { color: '#B91C1C' }]} numberOfLines={2}>
                {detailModal?.title}
              </Text>
              <TouchableOpacity onPress={() => setDetailModal(null)} style={s.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator>
              <Text style={s.modalSubHead}>Standings</Text>
              {detailModal?.teams.map((tm, idx) => (
                <TouchableOpacity
                  key={tm.team_id}
                  onPress={() => {
                    setDetailModal(null);
                    openTeamProfile(tm.team_id);
                  }}
                  style={s.miniTeamRow}
                >
                  <View style={[s.teamNameWrap, { flex: 1 }]}>
                    <Text style={s.rankNum}>{idx + 1}</Text>
                    <TeamCrest logoUrl={tm.logo_url} name={tm.team_name} size={20} />
                    <Text style={s.miniTeamName}>{tm.team_name}</Text>
                    {tm.badge ? (
                      <View style={s.qualBadge}><Text style={s.qualBadgeText}>{tm.badge}</Text></View>
                    ) : null}
                  </View>
                  <Text style={s.miniStatText}>
                    P:{tm.played} W:{tm.won} L:{tm.lost} Pts:{tm.points} NRR:{tm.nrr >= 0 ? '+' : ''}{Number(tm.nrr).toFixed(2)}
                  </Text>
                </TouchableOpacity>
              ))}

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
    paddingVertical: 32,
    paddingHorizontal: 14,
    borderTopWidth: 3,
    borderBottomWidth: 3,
    borderColor: '#F59E0B'
  },
  stadiumBg: {
    maxWidth: 1380,
    width: '100%',
    alignSelf: 'center'
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 20
  },
  kickerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 8
  },
  kickerText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#B91C1C',
    letterSpacing: 0.8
  },
  mainTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center'
  },
  mainSubtitle: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 680
  },
  tourSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 14,
    paddingHorizontal: 4
  },
  tourPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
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
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E'
  },
  tourPillTextActive: {
    color: '#FEF9C3'
  },
  stageHeaderRow: {
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 4
  },
  stagePill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5
  },
  stagePillText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  trophyWrapper: {
    alignItems: 'center',
    width: '100%'
  },
  trophyCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 18,
    borderWidth: 2,
    borderBottomWidth: 5,
    alignItems: 'center',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 6
  },
  trophyOrb: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center'
  },
  trophyKicker: {
    fontSize: 13,
    fontWeight: '900',
    color: '#B91C1C',
    marginTop: 10,
    letterSpacing: 0.8,
    textAlign: 'center'
  },
  championName: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A'
  },
  trophyPendingTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#92400E',
    marginTop: 2,
    textAlign: 'center'
  },
  trophySubText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 2
  },
  trophyScoreBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6
  },
  trophyResultText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B45309',
    textAlign: 'center'
  },
  stageGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    flexWrap: 'wrap',
    width: '100%'
  },
  groupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    width: '100%'
  },
  matchCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    gap: 8
  },
  matchCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  matchStageTag: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999
  },
  statusLive: { backgroundColor: '#DC2626' },
  statusDone: { backgroundColor: '#15803D' },
  statusUpcoming: { backgroundColor: '#F59E0B' },
  statusPillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF'
  },
  matchTeamRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderColor: '#FEF3C7'
  },
  winnerHighlightRow: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B'
  },
  teamNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    paddingRight: 6
  },
  matchTeamName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A'
  },
  captainText: {
    fontSize: 10.5,
    color: '#64748B'
  },
  matchScoreText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#B91C1C'
  },
  vsDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  vsLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#FDE68A'
  },
  vsText: {
    fontSize: 10,
    fontWeight: '900'
  },
  matchFooter: {
    borderTopWidth: 1,
    borderTopColor: '#FEF3C7',
    paddingTop: 6
  },
  matchMetaText: {
    fontSize: 10.5,
    color: '#64748B'
  },
  matchResultText: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2
  },
  branchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    gap: 6
  },
  groupCard: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    gap: 5
  },
  branchCardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  branchTitle: {
    fontSize: 13.5,
    fontWeight: '900'
  },
  branchHint: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309'
  },
  miniHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingBottom: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: '#FEF3C7'
  },
  miniHeaderCol: {
    fontSize: 10,
    fontWeight: '900',
    color: '#92400E'
  },
  miniTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: 6
  },
  qualifiedRow: {
    backgroundColor: '#FEF9C3',
    borderLeftWidth: 3,
    borderLeftColor: '#DC2626'
  },
  rankNum: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#64748B',
    width: 14
  },
  miniTeamName: {
    fontSize: 12,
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
    fontSize: 11,
    color: '#334155',
    textAlign: 'center'
  },
  miniCellBold: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#B91C1C',
    textAlign: 'center'
  },
  miniStatText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155'
  },
  awaitingText: {
    fontSize: 11.5,
    color: '#64748B',
    fontStyle: 'italic',
    paddingVertical: 6
  },
  mobileDetailBtn: {
    marginTop: 4,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1.2,
    alignItems: 'center',
    backgroundColor: '#FFFBEB'
  },
  stateBox: {
    padding: 36,
    alignItems: 'center',
    gap: 10
  },
  stateText: {
    fontSize: 13.5,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 620,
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
    fontWeight: '900',
    flex: 1
  },
  modalCloseBtn: {
    backgroundColor: '#DC2626',
    padding: 6,
    borderRadius: 8
  },
  modalSubHead: {
    fontSize: 12,
    fontWeight: '900',
    color: '#B45309',
    textTransform: 'uppercase',
    marginBottom: 6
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
