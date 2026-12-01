/**
 * mobile_frontend/screens/home/HomeSections.tsx
 * Clean, responsive, accessible public homepage sections for CFVD.
 * Uses shared portalTheme tokens (#FBFAF5 / #FFFFFF / #F5B800 / #8A6400 / #171717 / #5B5B5B)
 * and shared motion primitives (Reveal, HeroWordReveal, useCountUp, ShimmerSkeleton).
 */

import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  PORTAL_CARD_STYLE,
  PORTAL_COLORS,
  PORTAL_FONTS,
  PORTAL_LAYOUT,
  TABULAR_NUMS_STYLE,
} from '../../src/theme/portalTheme';
import {
  HeroWordReveal,
  MOTION_EASE_CUBIC,
  Reveal,
  ShimmerSkeleton,
  useCountUp,
  useReducedMotion,
  useReveal,
} from '../../src/utils/motion';
import ChampionshipTreeRoadmap from '../../src/components/portal/ChampionshipTreeRoadmap';

const IMG_LOGO = require('../../assets/logo_transparent.png');

// ─── SHARED SECTION HEADER ───────────────────────────────────────────────────
export const SectionHeader: React.FC<{
  label: string;
  title: string;
  description: string;
}> = ({ label, title, description }) => (
  <View style={secStyles.headerWrap}>
    <Text style={secStyles.headerLabel}>{label.toUpperCase()}</Text>
    <Text style={secStyles.headerTitle}>{title}</Text>
    <Text style={secStyles.headerDesc}>{description}</Text>
  </View>
);

export const CalmEmptyState: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <View style={[PORTAL_CARD_STYLE, secStyles.emptyBox]}>
    <Text style={secStyles.emptyTitle}>{title}</Text>
    <Text style={secStyles.emptySub}>{subtitle}</Text>
  </View>
);

// ─── 1. HERO SECTION ─────────────────────────────────────────────────────────
export const HomeHeroSection: React.FC<{
  isMobile: boolean;
  matchesCount: number;
  tournamentsCount: number;
  playersCount: number;
  hasLoaded: boolean;
  onOpenMatchCentre: () => void;
  onOpenLiveScorecard: () => void;
  onOpenRegistration: () => void;
}> = ({
  isMobile,
  matchesCount,
  tournamentsCount,
  playersCount,
  hasLoaded,
  onOpenMatchCentre,
  onOpenLiveScorecard,
  onOpenRegistration,
}) => {
  const reducedMotion = useReducedMotion();
  const [emblemReady, setEmblemReady] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setEmblemReady(true);
      return;
    }
    const id = requestAnimationFrame(() => setEmblemReady(true));
    return () => cancelAnimationFrame(id);
  }, [reducedMotion]);

  const statMatches = useCountUp(matchesCount > 0 ? matchesCount : null, hasLoaded, 900);
  const statTournaments = useCountUp(tournamentsCount > 0 ? tournamentsCount : null, hasLoaded, 900);
  const statPlayers = useCountUp(playersCount > 0 ? playersCount : null, hasLoaded, 900);

  return (
    <View style={[secStyles.heroWrap, isMobile && secStyles.heroWrapMobile]}>
      <View style={secStyles.container}>
        <View style={[secStyles.heroRow, isMobile && secStyles.heroRowMobile]}>
          {/* Left Column */}
          <View style={[secStyles.heroContentCol, isMobile && secStyles.heroContentColMobile]}>
            <View style={secStyles.overlinePill}>
              <Text style={secStyles.overlineText}>
                CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT
              </Text>
            </View>

            <HeroWordReveal
              text="Chasing Cricket Excellence Together"
              style={[secStyles.heroHeadline, isMobile && secStyles.heroHeadlineMobile] as any}
              wordStaggerMs={60}
              duration={450}
            />

            <Text style={[secStyles.heroDesc, isMobile && secStyles.heroDescMobile]}>
              Governing, developing, and fostering grassroots, collegiate, and competitive cricket across
              Srivilliputhur, Sivakasi, Rajapalayam, Sattur, Aruppukottai, and Virudhunagar.
            </Text>

            {/* CTA Buttons (reveal last) */}
            <Reveal delay={300} duration={420} distance={14} immediate>
              <View style={[secStyles.heroCtaRow, isMobile && secStyles.heroCtaRowMobile]}>
                <TouchableOpacity
                  style={secStyles.ctaPrimary}
                  onPress={onOpenMatchCentre}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                >
                  <Text style={secStyles.ctaPrimaryText}>Match Centre Live</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={secStyles.ctaSecondary}
                  onPress={onOpenLiveScorecard}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                >
                  <Text style={secStyles.ctaSecondaryText}>Live Scorecard</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={secStyles.ctaGhost}
                  onPress={onOpenRegistration}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                >
                  <Text style={secStyles.ctaGhostText}>Register Team or Player</Text>
                </TouchableOpacity>
              </View>
            </Reveal>

            {/* Real-data Headline Stats (count-up once, 900ms, only from real data) */}
            {(statMatches !== null || statTournaments !== null || statPlayers !== null) && (
              <View style={[secStyles.heroStatsRow, isMobile && secStyles.heroStatsRowMobile]}>
                {statMatches !== null && (
                  <View style={secStyles.heroStatBox}>
                    <Text style={[secStyles.heroStatValue, TABULAR_NUMS_STYLE]}>{statMatches}</Text>
                    <Text style={secStyles.heroStatLabel}>Sanctioned Matches</Text>
                  </View>
                )}
                {statTournaments !== null && (
                  <View style={secStyles.heroStatBox}>
                    <Text style={[secStyles.heroStatValue, TABULAR_NUMS_STYLE]}>{statTournaments}</Text>
                    <Text style={secStyles.heroStatLabel}>Active Tournaments</Text>
                  </View>
                )}
                {statPlayers !== null && (
                  <View style={secStyles.heroStatBox}>
                    <Text style={[secStyles.heroStatValue, TABULAR_NUMS_STYLE]}>{statPlayers}</Text>
                    <Text style={secStyles.heroStatLabel}>Registered Players</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Right Column: Temple Emblem (fades/scales from 0.96 in 600ms) */}
          <View style={[secStyles.heroEmblemCol, isMobile && secStyles.heroEmblemColMobile]}>
            <View
              style={[
                secStyles.heroEmblemCard,
                Platform.OS === 'web'
                  ? ({
                      opacity: emblemReady ? 1 : 0,
                      transform: [{ scale: emblemReady ? 1 : 0.96 }],
                      transitionProperty: 'opacity, transform',
                      transitionDuration: reducedMotion ? '0ms' : '600ms',
                      transitionTimingFunction: MOTION_EASE_CUBIC,
                    } as any)
                  : {},
              ]}
            >
              <Image
                source={IMG_LOGO}
                style={[secStyles.heroEmblemImg, isMobile && secStyles.heroEmblemImgMobile]}
                resizeMode="contain"
              />
              <Text style={secStyles.heroEmblemCaption}>Official District Governing Body</Text>
              <Text style={secStyles.heroEmblemSub}>Reg. Under Tamil Nadu Societies Act</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

// ─── 2. LIVE / NEXT MATCH STRIP ──────────────────────────────────────────────
export const HomeLiveTickerBar: React.FC<{
  liveMatch: any;
  nextOrRecentMatch: any;
  onPressMatch: (m: any) => void;
}> = ({ liveMatch, nextOrRecentMatch, onPressMatch }) => {
  const target = liveMatch || nextOrRecentMatch;
  if (!target) return null;

  const isLive = Boolean(liveMatch);
  const summary = isLive
    ? `${target.teamA} ${target.scoreA || ''} vs ${target.teamB} ${target.scoreB && target.scoreB !== 'Yet to bat' ? target.scoreB : '(Yet to bat)'} — ${target.venue || 'CFVD Ground'}`
    : `${target.teamA} vs ${target.teamB} — ${target.result || target.result_summary || target.match_date || 'Upcoming Fixture'} (${target.venue || 'CFVD Ground'})`;

  return (
    <View style={secStyles.tickerBar}>
      <View style={[secStyles.container, secStyles.tickerInner]}>
        <View
          style={[
            secStyles.tickerBadge,
            isLive ? secStyles.tickerBadgeLive : secStyles.tickerBadgeNext,
          ]}
          {...(Platform.OS === 'web' && isLive ? ({ className: 'cfvd-live-pulse' } as any) : {})}
        >
          <Text style={[secStyles.tickerBadgeText, isLive ? { color: '#FFFFFF' } : { color: PORTAL_COLORS.ink }]}>
            {isLive ? 'LIVE' : 'NEXT MATCH'}
          </Text>
        </View>

        <View
          style={secStyles.tickerTrackWrap}
          {...(Platform.OS === 'web' ? ({ className: 'cfvd-ticker-wrap' } as any) : {})}
        >
          <TouchableOpacity
            onPress={() => onPressMatch(target)}
            activeOpacity={0.8}
            accessibilityRole="button"
            style={{ flex: 1 }}
          >
            {Platform.OS === 'web' ? (
              <View {...({ className: 'cfvd-ticker-track' } as any)}>
                <Text style={secStyles.tickerText}>{summary}   •   </Text>
                <Text style={secStyles.tickerText}>{summary}   •   </Text>
              </View>
            ) : (
              <Text style={secStyles.tickerText} numberOfLines={1}>{summary}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export const HomeMatchCentreSection: React.FC<{
  isMobile: boolean;
  loading: boolean;
  matches: any[];
  filter: 'all' | 'live' | 'upcoming' | 'postponed' | 'results';
  onChangeFilter: (f: 'all' | 'live' | 'upcoming' | 'postponed' | 'results') => void;
  onOpenScorecard: (m: any) => void;
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, loading, matches, filter, onChangeFilter, onOpenScorecard, onLayoutSection }) => {
  const filters: Array<{ key: 'all' | 'live' | 'upcoming' | 'results' | 'postponed'; label: string }> = [
    { key: 'all', label: 'All Matches' },
    { key: 'live', label: 'Live' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'results', label: 'Results' },
    { key: 'postponed', label: 'Postponed' },
  ];

  const visibleMatches = matches.slice(0, 8);

  return (
    <View
      nativeID="cfvd-section-match-centre"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View style={secStyles.container}>
        <SectionHeader
          label="Match Centre"
          title="Live & Upcoming District Fixtures"
          description="Follow live scores, toss updates, and official results across Virudhunagar District."
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={secStyles.filterRow}>
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[secStyles.filterPill, active && secStyles.filterPillActive]}
                onPress={() => onChangeFilter(f.key)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Text style={[secStyles.filterPillText, active && secStyles.filterPillTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={{ minHeight: 170 }}>
          {loading ? (
            <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[secStyles.gridItem3, isMobile && secStyles.gridItemFull]}>
                  <ShimmerSkeleton height={156} />
                </View>
              ))}
            </View>
          ) : visibleMatches.length === 0 ? (
            <CalmEmptyState
              title="No matches in this view"
              subtitle="Check another match filter or return shortly for updated fixtures."
            />
          ) : (
            <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
              {visibleMatches.map((m, idx) => {
                const st = String(m.status || m.rawStatus || '').toUpperCase();
                const isLive = st === 'LIVE' || st === 'INNINGS_BREAK';
                return (
                  <Reveal
                    key={m.id || idx}
                    staggerIndex={idx}
                    maxStaggerItems={8}
                    style={[secStyles.gridItem3, isMobile && secStyles.gridItemFull] as any}
                  >
                    <TouchableOpacity
                      style={PORTAL_CARD_STYLE}
                      onPress={() => onOpenScorecard(m)}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                    >
                      <View style={secStyles.cardMetaRow}>
                        <Text style={secStyles.cardTag} numberOfLines={1}>
                          {m.tournament || m.tournament_name || 'District Match'}
                        </Text>
                        <View style={[secStyles.statusBadge, isLive ? secStyles.statusBadgeLive : secStyles.statusBadgeMuted]}>
                          <Text style={[secStyles.statusBadgeText, isLive ? { color: '#FFFFFF' } : { color: PORTAL_COLORS.accentDarkText }]}>
                            {isLive ? 'LIVE' : st || 'SCHEDULED'}
                          </Text>
                        </View>
                      </View>

                      <View style={secStyles.matchTeamLine}>
                        <Text style={secStyles.matchTeamName} numberOfLines={1}>{m.teamA || 'Team A'}</Text>
                        <Text style={[secStyles.matchScore, TABULAR_NUMS_STYLE]}>{m.scoreA || '—'}</Text>
                      </View>

                      <View style={secStyles.matchTeamLine}>
                        <Text style={secStyles.matchTeamName} numberOfLines={1}>{m.teamB || 'Team B'}</Text>
                        <Text style={[secStyles.matchScore, TABULAR_NUMS_STYLE]}>{m.scoreB || '—'}</Text>
                      </View>

                      <Text style={secStyles.cardFooterText} numberOfLines={1}>
                        {m.result || m.result_summary || `${m.match_date || m.date || 'Date TBA'} • ${m.venue || 'CFVD Ground'}`}
                      </Text>
                    </TouchableOpacity>
                  </Reveal>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

// ─── 3. TOURNAMENTS SECTION ──────────────────────────────────────────────────
export const HomeTournamentsSection: React.FC<{
  isMobile: boolean;
  tournaments: any[];
  onSelectTournament: (t: any) => void;
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, tournaments, onSelectTournament, onLayoutSection }) => {
  const visible = tournaments.slice(0, 8);

  return (
    <View
      nativeID="cfvd-section-tournaments"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View style={secStyles.container}>
        <SectionHeader
          label="Tournaments"
          title="Sanctioned District Competitions"
          description="Official league tables, knockout progressions, and district championship brackets."
        />

        {visible.length === 0 ? (
          <CalmEmptyState
            title="No active tournaments published"
            subtitle="Upcoming Virudhunagar District tournaments will appear here once scheduled."
          />
        ) : (
          <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
            {visible.map((t, idx) => (
              <Reveal
                key={t.id || idx}
                staggerIndex={idx}
                maxStaggerItems={8}
                style={[secStyles.gridItem3, isMobile && secStyles.gridItemFull] as any}
              >
                <TouchableOpacity
                  style={PORTAL_CARD_STYLE}
                  onPress={() => onSelectTournament(t)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                >
                  <View style={secStyles.cardMetaRow}>
                    <Text style={secStyles.cardTag}>{t.season || '2026'}</Text>
                    <View style={secStyles.statusBadgeMuted}>
                      <Text style={[secStyles.statusBadgeText, { color: PORTAL_COLORS.accentDarkText }]}>
                        {String(t.status || 'ACTIVE').replace(/_/g, ' ')}
                      </Text>
                    </View>
                  </View>
                  <Text style={secStyles.cardHeading} numberOfLines={2}>{t.name}</Text>
                  <Text style={secStyles.cardFooterText} numberOfLines={1}>
                    {t.format || 'T20'} • {t.venue || 'CFVD District Grounds'}
                  </Text>
                </TouchableOpacity>
              </Reveal>
            ))}
          </View>
        )}

        <View style={{ marginTop: 28 }}>
          <ChampionshipTreeRoadmap />
        </View>
      </View>
    </View>
  );
};

// ─── 4. POINTS TABLE SECTION ─────────────────────────────────────────────────
export const HomePointsTableSection: React.FC<{
  isMobile: boolean;
  tournaments: any[];
  selectedTournamentId: string;
  onSelectTournamentId: (id: string) => void;
  loading: boolean;
  rows: any[];
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, tournaments, selectedTournamentId, onSelectTournamentId, loading, rows, onLayoutSection }) => {
  const { ref, visible, reducedMotion } = useReveal({ duration: 420, distance: 16 });
  const visibleRows = rows.slice(0, 12);
  const maxPts = Math.max(1, ...visibleRows.map((r) => Number(r.points ?? r.pts ?? 0)));

  return (
    <View
      nativeID="cfvd-section-points-table"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View ref={ref} style={secStyles.container}>
        <SectionHeader
          label="Standings"
          title="Official Points Table"
          description="Live standings, net run rate, and qualification positions updated after every completed match."
        />

        {tournaments.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={secStyles.filterRow}>
            {tournaments.map((t) => {
              const active = t.id === selectedTournamentId;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[secStyles.filterPill, active && secStyles.filterPillActive]}
                  onPress={() => onSelectTournamentId(t.id)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Text style={[secStyles.filterPillText, active && secStyles.filterPillTextActive]}>
                    {t.short_name || t.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <View style={{ minHeight: 220 }}>
          {loading ? (
            <ShimmerSkeleton height={220} />
          ) : visibleRows.length === 0 ? (
            <CalmEmptyState
              title="No standings recorded yet"
              subtitle="Points and net run rate will populate automatically once matches conclude."
            />
          ) : (
            <View style={[PORTAL_CARD_STYLE, { padding: 0, overflow: 'hidden' }]}>
              <View style={secStyles.tableHead}>
                <Text style={[secStyles.tableHeadCell, { width: 32 }]}>#</Text>
                <Text style={[secStyles.tableHeadCell, { flex: 1 }]}>Team</Text>
                <Text style={[secStyles.tableHeadCell, { width: 36, textAlign: 'center' }]}>P</Text>
                <Text style={[secStyles.tableHeadCell, { width: 36, textAlign: 'center' }]}>W</Text>
                <Text style={[secStyles.tableHeadCell, { width: 36, textAlign: 'center' }]}>L</Text>
                {!isMobile && <Text style={[secStyles.tableHeadCell, { width: 90 }]}>Form</Text>}
                <Text style={[secStyles.tableHeadCell, { width: 44, textAlign: 'center' }]}>Pts</Text>
                <Text style={[secStyles.tableHeadCell, { width: 58, textAlign: 'right' }]}>NRR</Text>
              </View>

              {visibleRows.map((row, idx) => {
                const pts = Number(row.points ?? row.pts ?? 0);
                const barRatio = Math.max(0.08, Math.min(1, pts / maxPts));
                const nrrVal = Number(row.nrr ?? 0);
                const delayMs = Math.min(idx, 7) * 55;

                return (
                  <View
                    key={row.team_id || row.team || idx}
                    style={[
                      secStyles.tableRow,
                      idx % 2 === 1 && { backgroundColor: PORTAL_COLORS.pageBg },
                      Platform.OS === 'web' && ({
                        opacity: visible ? 1 : 0,
                        transform: [{ translateY: visible ? 0 : 12 }],
                        transitionProperty: 'opacity, transform',
                        transitionDuration: reducedMotion ? '0ms' : '380ms',
                        transitionDelay: reducedMotion ? '0ms' : `${delayMs}ms`,
                        transitionTimingFunction: MOTION_EASE_CUBIC,
                      } as any),
                    ]}
                  >
                    <Text style={[secStyles.tableCell, TABULAR_NUMS_STYLE, { width: 32, fontWeight: '700' }]}>
                      {idx + 1}
                    </Text>
                    <Text style={[secStyles.tableCell, { flex: 1, fontWeight: '600' }]} numberOfLines={1}>
                      {row.team_name || row.team || 'Team'}
                    </Text>
                    <Text style={[secStyles.tableCell, TABULAR_NUMS_STYLE, { width: 36, textAlign: 'center' }]}>
                      {row.played ?? row.p ?? 0}
                    </Text>
                    <Text style={[secStyles.tableCell, TABULAR_NUMS_STYLE, { width: 36, textAlign: 'center' }]}>
                      {row.won ?? row.w ?? 0}
                    </Text>
                    <Text style={[secStyles.tableCell, TABULAR_NUMS_STYLE, { width: 36, textAlign: 'center' }]}>
                      {row.lost ?? row.l ?? 0}
                    </Text>

                    {!isMobile && (
                      <View style={{ width: 90, paddingRight: 10, justifyContent: 'center' }}>
                        <View style={secStyles.formTrack}>
                          <View
                            style={[
                              secStyles.formBar,
                              Platform.OS === 'web'
                                ? ({
                                    width: `${Math.round(barRatio * 100)}%`,
                                    transform: [{ scaleX: visible ? 1 : 0 }],
                                    transformOrigin: 'left',
                                    transitionProperty: 'transform',
                                    transitionDuration: reducedMotion ? '0ms' : '520ms',
                                    transitionDelay: reducedMotion ? '0ms' : `${delayMs + 80}ms`,
                                    transitionTimingFunction: MOTION_EASE_CUBIC,
                                  } as any)
                                : { width: `${Math.round(barRatio * 100)}%` },
                            ]}
                          />
                        </View>
                      </View>
                    )}

                    <Text style={[secStyles.tableCellBold, TABULAR_NUMS_STYLE, { width: 44, textAlign: 'center' }]}>
                      {pts}
                    </Text>
                    <Text
                      style={[
                        secStyles.tableCell,
                        TABULAR_NUMS_STYLE,
                        { width: 58, textAlign: 'right', color: nrrVal < 0 ? PORTAL_COLORS.red : PORTAL_COLORS.ink },
                      ]}
                    >
                      {nrrVal >= 0 ? '+' : ''}
                      {nrrVal.toFixed(2)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

// ─── 5. RECORDS SECTION ──────────────────────────────────────────────────────
export const HomeRecordsSection: React.FC<{
  isMobile: boolean;
  topBatsmen: any[];
  topBowlers: any[];
  topFielders: any[];
  ratingLeaders: any[];
  loadingLeaders: boolean;
  onOpenPlayer: (playerId: string, playerName: string) => void;
  onLayoutSection: (y: number) => void;
}> = ({
  isMobile,
  topBatsmen,
  topBowlers,
  topFielders,
  ratingLeaders,
  loadingLeaders,
  onOpenPlayer,
  onLayoutSection,
}) => {
  const [tab, setTab] = useState<'batting' | 'bowling' | 'fielding' | 'ratings'>('batting');

  const activeRows =
    tab === 'batting'
      ? topBatsmen
      : tab === 'bowling'
        ? topBowlers
        : tab === 'fielding'
          ? topFielders
          : ratingLeaders;

  const visibleRows = activeRows.slice(0, 8);

  return (
    <View
      nativeID="cfvd-section-stats"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View style={secStyles.container}>
        <SectionHeader
          label="Season Records"
          title="District Performance Leaders"
          description="Verified batting, bowling, fielding, and official CFVD rating leaders."
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={secStyles.filterRow}>
          {[
            { key: 'batting', label: 'Top Batters' },
            { key: 'bowling', label: 'Top Bowlers' },
            { key: 'fielding', label: 'Top Fielders' },
            { key: 'ratings', label: 'Rating Leaders' },
          ].map((item) => {
            const active = tab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[secStyles.filterPill, active && secStyles.filterPillActive]}
                onPress={() => setTab(item.key as any)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Text style={[secStyles.filterPillText, active && secStyles.filterPillTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={{ minHeight: 160 }}>
          {tab === 'ratings' && loadingLeaders ? (
            <ShimmerSkeleton height={160} />
          ) : visibleRows.length === 0 ? (
            <CalmEmptyState
              title="No performance records available yet"
              subtitle="Verified player records appear here once official match scorecards are finalized."
            />
          ) : (
            <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
              {visibleRows.map((p, idx) => {
                const name = p.player_name || p.name || 'Player';
                const team = p.team_name || p.team || 'CFVD Squad';
                const statValue =
                  tab === 'batting'
                    ? `${p.runs ?? 0} Runs`
                    : tab === 'bowling'
                      ? `${p.wickets ?? 0} Wkts`
                      : tab === 'fielding'
                        ? `${p.catches ?? p.dismissals ?? 0} Dismissals`
                        : `${Number(p.overall_rating ?? p.rating ?? 0).toFixed(1)} Rating`;

                return (
                  <Reveal
                    key={p.player_id || p.id || idx}
                    staggerIndex={idx}
                    maxStaggerItems={8}
                    style={[secStyles.gridItem4, isMobile && secStyles.gridItemFull] as any}
                  >
                    <TouchableOpacity
                      style={PORTAL_CARD_STYLE}
                      onPress={() => onOpenPlayer(p.player_id || p.id, name)}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                    >
                      <View style={secStyles.cardMetaRow}>
                        <Text style={[secStyles.cardTag, TABULAR_NUMS_STYLE]}>Rank #{idx + 1}</Text>
                      </View>
                      <Text style={secStyles.cardHeading} numberOfLines={1}>{name}</Text>
                      <Text style={secStyles.cardSubText} numberOfLines={1}>{team}</Text>
                      <Text style={[secStyles.recordStatValue, TABULAR_NUMS_STYLE]}>{statValue}</Text>
                    </TouchableOpacity>
                  </Reveal>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

// ─── 6. ACADEMY SECTION ──────────────────────────────────────────────────────
export const HomeAcademySection: React.FC<{
  isMobile: boolean;
  onOpenRegistration: () => void;
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, onOpenRegistration, onLayoutSection }) => {
  const programs = [
    {
      title: 'Under-14 & Under-16 Grassroots',
      detail: 'Structured technical fundamentals, fitness conditioning, and inter-taluk match exposure.',
    },
    {
      title: 'Under-19 & Collegiate Pathway',
      detail: 'Red-ball and white-ball tactical preparation for district and state selection trials.',
    },
    {
      title: 'Match Officials & Coaching Clinic',
      detail: 'Certified umpire, scorer, and level-based coaching workshops across Virudhunagar.',
    },
  ];

  return (
    <View
      nativeID="cfvd-section-academy"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View style={secStyles.container}>
        <SectionHeader
          label="Academy"
          title="District Cricket Development Pathway"
          description="Year-round coaching, talent identification, and certified match-official training."
        />

        <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
          {programs.map((prog, idx) => (
            <Reveal
              key={prog.title}
              staggerIndex={idx}
              maxStaggerItems={8}
              style={[secStyles.gridItem3, isMobile && secStyles.gridItemFull] as any}
            >
              <View style={PORTAL_CARD_STYLE}>
                <Text style={secStyles.cardTag}>PATHWAY 0{idx + 1}</Text>
                <Text style={secStyles.cardHeading}>{prog.title}</Text>
                <Text style={secStyles.cardBodyText}>{prog.detail}</Text>
              </View>
            </Reveal>
          ))}
        </View>

        <View style={{ marginTop: 18, alignItems: 'flex-start' }}>
          <TouchableOpacity style={secStyles.ctaPrimary} onPress={onOpenRegistration} activeOpacity={0.85}>
            <Text style={secStyles.ctaPrimaryText}>Apply for Academy Trials</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

// ─── 7. FACILITIES & GROUNDS SECTION ─────────────────────────────────────────
export const HomeFacilitiesSection: React.FC<{
  isMobile: boolean;
  grounds: Array<{ groundName: string; inCharge?: string; location?: string }>;
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, grounds, onLayoutSection }) => {
  const defaultGrounds = [
    { groundName: 'Kamarajar District Stadium', inCharge: 'Virudhunagar HQ' },
    { groundName: 'Ramco Cements Turf Ground', inCharge: 'Rajapalayam' },
    { groundName: 'Mepco Schlenk Turf Ground', inCharge: 'Sivakasi' },
    { groundName: 'PACR Polytechnic Ground', inCharge: 'Rajapalayam' },
    { groundName: 'AAA Engineering Ground', inCharge: 'Virudhunagar' },
    { groundName: 'CFVD Association Ground', inCharge: 'District Unit' },
  ];
  const list = grounds.length > 0 ? grounds : defaultGrounds;

  return (
    <View
      nativeID="cfvd-section-grounds"
      onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
      style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
    >
      <View style={secStyles.container}>
        <SectionHeader
          label="Facilities"
          title="Approved District Grounds & Venues"
          description="Turf and matting venues maintained for sanctioned CFVD league and knockout fixtures."
        />

        <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
          {list.slice(0, 6).map((g, idx) => (
            <Reveal
              key={g.groundName}
              staggerIndex={idx}
              maxStaggerItems={8}
              style={[secStyles.gridItem3, isMobile && secStyles.gridItemFull] as any}
            >
              <View style={PORTAL_CARD_STYLE}>
                <Text style={secStyles.cardTag}>APPROVED VENUE</Text>
                <Text style={secStyles.cardHeading}>{g.groundName}</Text>
                <Text style={secStyles.cardSubText}>{g.inCharge || (g as any).location || 'Virudhunagar District'}</Text>
              </View>
            </Reveal>
          ))}
        </View>
      </View>
    </View>
  );
};

// ─── 8. COMMITTEE SECTION ────────────────────────────────────────────────────
export const HomeCommitteeSection: React.FC<{
  isMobile: boolean;
  committeeMembers: Array<{ name: string; role: string; location?: string }>;
  onLayoutSection: (y: number) => void;
}> = ({ isMobile, committeeMembers, onLayoutSection }) => (
  <View
    nativeID="cfvd-section-committee"
    onLayout={(e) => onLayoutSection(e.nativeEvent.layout.y)}
    style={[secStyles.sectionWrap, isMobile && secStyles.sectionWrapMobile]}
  >
    <View style={secStyles.container}>
      <SectionHeader
        label="Committee"
        title="Executive Committee & Office Bearers"
        description="Elected governance and tournament committee overseeing cricket operations across the district."
      />

      {committeeMembers.length === 0 ? (
        <CalmEmptyState
          title="Committee directory updating"
          subtitle="Official office-bearer assignments are published by the association secretariat."
        />
      ) : (
        <View style={[secStyles.gridRow, isMobile && secStyles.gridCol]}>
          {committeeMembers.slice(0, 8).map((m, idx) => (
            <Reveal
              key={`${m.name}-${idx}`}
              staggerIndex={idx}
              maxStaggerItems={8}
              style={[secStyles.gridItem4, isMobile && secStyles.gridItemFull] as any}
            >
              <View style={PORTAL_CARD_STYLE}>
                <Text style={secStyles.cardTag}>{m.role}</Text>
                <Text style={secStyles.cardHeading}>{m.name}</Text>
                {m.location ? <Text style={secStyles.cardSubText}>{m.location}</Text> : null}
              </View>
            </Reveal>
          ))}
        </View>
      )}
    </View>
  </View>
);

// ─── 9. FOOTER ───────────────────────────────────────────────────────────────
export const HomeFooter: React.FC<{
  isMobile: boolean;
  onScrollToSection: (sec: string) => void;
  onNavigate: (screen: any, params?: any) => void;
}> = ({ isMobile, onScrollToSection, onNavigate }) => (
  <View nativeID="cfvd-section-contact" style={secStyles.footerWrap}>
    <View style={secStyles.container}>
      <View style={[secStyles.footerGrid, isMobile && secStyles.gridCol]}>
        <View style={{ flex: 2, minWidth: isMobile ? '100%' : 240 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <Image source={IMG_LOGO} style={{ width: 38, height: 38 }} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={secStyles.footerBrandTitle}>Cricket Federation of Virudhunagar District</Text>
              <Text style={secStyles.footerMotto}>Enjoy the game and chase your dreams</Text>
            </View>
          </View>
          <Text style={secStyles.footerDesc}>
            Recognized governing cricket administration for Virudhunagar District, dedicated to competitive
            excellence and transparent scoring.
          </Text>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <Text style={secStyles.footerColTitle}>Match Centre</Text>
          <TouchableOpacity onPress={() => onScrollToSection('matchCentre')}>
            <Text style={secStyles.footerLink}>Live &amp; Upcoming Matches</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onScrollToSection('tournaments')}>
            <Text style={secStyles.footerLink}>Tournaments &amp; Tree</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onScrollToSection('pointsTable')}>
            <Text style={secStyles.footerLink}>Points Table</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onScrollToSection('stats')}>
            <Text style={secStyles.footerLink}>Season Records</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <Text style={secStyles.footerColTitle}>Portal Access</Text>
          <TouchableOpacity onPress={() => onNavigate('Registration')}>
            <Text style={secStyles.footerLink}>Player Registration</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onNavigate('Registration', { initialRole: 'TEAM' })}>
            <Text style={secStyles.footerLink}>Team Affiliation</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onNavigate('Login', { initialRole: 'SCORER' })}>
            <Text style={secStyles.footerLink}>Scorer Console</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onNavigate('Admin')}>
            <Text style={secStyles.footerLink}>Admin &amp; Officials</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <Text style={secStyles.footerColTitle}>Engineering Partner</Text>
          <Text style={secStyles.footerBrandTitle}>Anjana Infotech</Text>
          <TouchableOpacity
            onPress={() => Linking.openURL('https://anjanainfotech.in')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
          >
            <Ionicons name="globe-outline" size={14} color={PORTAL_COLORS.accentDarkText} />
            <Text style={[secStyles.footerLink, { color: PORTAL_COLORS.accentDarkText, fontWeight: '700' }]}>
              anjanainfotech.in
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={secStyles.footerBottom}>
        <Text style={secStyles.footerCopy}>
          © 2026 Cricket Federation of Virudhunagar District. All Rights Reserved.
        </Text>
        <Text style={secStyles.footerCopy}>Privacy Policy • Terms of Use • Constitution</Text>
      </View>
    </View>
  </View>
);

const secStyles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: PORTAL_LAYOUT.maxWidth,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? 24 : 16,
  },
  sectionWrap: {
    paddingVertical: PORTAL_LAYOUT.sectionGapDesktop / 2,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    backgroundColor: PORTAL_COLORS.pageBg,
  },
  sectionWrapMobile: {
    paddingVertical: PORTAL_LAYOUT.sectionGapMobile / 2,
  },
  headerWrap: {
    marginBottom: 20,
    gap: 4,
  },
  headerLabel: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    letterSpacing: 1,
  },
  headerTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 26,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  headerDesc: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 14.5,
    color: PORTAL_COLORS.grey,
  },
  // Hero
  heroWrap: {
    backgroundColor: PORTAL_COLORS.surface,
    paddingVertical: 48,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
  },
  heroWrapMobile: {
    paddingVertical: 28,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 32,
  },
  heroRowMobile: {
    flexDirection: 'column',
    gap: 24,
  },
  heroContentCol: {
    flex: 1.35,
    gap: 14,
  },
  heroContentColMobile: {
    width: '100%',
    alignItems: 'flex-start',
  },
  overlinePill: {
    alignSelf: 'flex-start',
    backgroundColor: PORTAL_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  overlineText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    letterSpacing: 0.7,
  },
  heroHeadline: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  heroHeadlineMobile: {
    fontSize: 30,
    lineHeight: 36,
  },
  heroDesc: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 15.5,
    lineHeight: 24,
    color: PORTAL_COLORS.grey,
    maxWidth: 620,
  },
  heroDescMobile: {
    fontSize: 14,
    lineHeight: 21,
  },
  heroCtaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  heroCtaRowMobile: {
    width: '100%',
  },
  ctaPrimary: {
    backgroundColor: PORTAL_COLORS.accent,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  ctaPrimaryText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  ctaSecondary: {
    backgroundColor: PORTAL_COLORS.surface,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  ctaSecondaryText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  ctaGhost: {
    backgroundColor: PORTAL_COLORS.pageBg,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  ctaGhostText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    fontWeight: '600',
    color: PORTAL_COLORS.accentDarkText,
  },
  heroStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: PORTAL_COLORS.border,
  },
  heroStatsRowMobile: {
    gap: 16,
  },
  heroStatBox: {
    gap: 2,
  },
  heroStatValue: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 22,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  heroStatLabel: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.grey,
  },
  heroEmblemCol: {
    flex: 0.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEmblemColMobile: {
    width: '100%',
  },
  heroEmblemCard: {
    ...PORTAL_CARD_STYLE,
    backgroundColor: PORTAL_COLORS.pageBg,
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    width: '100%',
    maxWidth: 320,
  },
  heroEmblemImg: {
    width: 148,
    height: 148,
    marginBottom: 12,
  },
  heroEmblemImgMobile: {
    width: 112,
    height: 112,
  },
  heroEmblemCaption: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 14,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    textAlign: 'center',
  },
  heroEmblemSub: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.grey,
    textAlign: 'center',
    marginTop: 2,
  },
  // Ticker
  tickerBar: {
    backgroundColor: PORTAL_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    paddingVertical: 10,
  },
  tickerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tickerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tickerBadgeLive: {
    backgroundColor: PORTAL_COLORS.red,
  },
  tickerBadgeNext: {
    backgroundColor: PORTAL_COLORS.accent,
  },
  tickerBadgeText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  tickerTrackWrap: {
    flex: 1,
    overflow: 'hidden',
  },
  tickerText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    fontWeight: '600',
    color: PORTAL_COLORS.ink,
  },
  // Filters & Grids
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: PORTAL_COLORS.surface,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
  },
  filterPillActive: {
    backgroundColor: PORTAL_COLORS.accent,
    borderColor: PORTAL_COLORS.accent,
  },
  filterPillText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    fontWeight: '600',
    color: PORTAL_COLORS.grey,
  },
  filterPillTextActive: {
    color: PORTAL_COLORS.ink,
    fontWeight: '700',
  },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  gridCol: {
    flexDirection: 'column',
  },
  gridItem3: {
    flexBasis: '31.8%',
    minWidth: 260,
    flexGrow: 1,
  },
  gridItem4: {
    flexBasis: '23.5%',
    minWidth: 220,
    flexGrow: 1,
  },
  gridItemFull: {
    width: '100%',
    flexBasis: '100%',
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  cardTag: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeLive: {
    backgroundColor: PORTAL_COLORS.red,
  },
  statusBadgeMuted: {
    backgroundColor: PORTAL_COLORS.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: PORTAL_COLORS.border,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardHeading: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 16,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    marginBottom: 4,
  },
  cardSubText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    color: PORTAL_COLORS.grey,
  },
  cardBodyText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13.5,
    lineHeight: 20,
    color: PORTAL_COLORS.grey,
  },
  cardFooterText: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.grey,
    marginTop: 8,
  },
  matchTeamLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  matchTeamName: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 14,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
    flex: 1,
    paddingRight: 8,
  },
  matchScore: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 14,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
  },
  recordStatValue: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 18,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    marginTop: 8,
  },
  // Table
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PORTAL_COLORS.accentSoft,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tableHeadCell: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 11.5,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: PORTAL_COLORS.border,
  },
  tableCell: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    color: PORTAL_COLORS.ink,
  },
  tableCellBold: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 13.5,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
  },
  formTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: PORTAL_COLORS.trackMuted,
    overflow: 'hidden',
  },
  formBar: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: PORTAL_COLORS.accent,
  },
  // Empty State
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 4,
  },
  emptyTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 15,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  emptySub: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    color: PORTAL_COLORS.grey,
    textAlign: 'center',
  },
  // Footer
  footerWrap: {
    backgroundColor: PORTAL_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: PORTAL_COLORS.border,
    paddingTop: 36,
    paddingBottom: 24,
  },
  footerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
  },
  footerBrandTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 14,
    fontWeight: '700',
    color: PORTAL_COLORS.ink,
  },
  footerMotto: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.accentDarkText,
  },
  footerDesc: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12.5,
    lineHeight: 19,
    color: PORTAL_COLORS.grey,
  },
  footerColTitle: {
    fontFamily: PORTAL_FONTS.heading,
    fontSize: 12,
    fontWeight: '700',
    color: PORTAL_COLORS.accentDarkText,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  footerLink: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 13,
    color: PORTAL_COLORS.ink,
    paddingVertical: 2,
  },
  footerBottom: {
    marginTop: 24,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: PORTAL_COLORS.border,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerCopy: {
    fontFamily: PORTAL_FONTS.body,
    fontSize: 12,
    color: PORTAL_COLORS.grey,
  },
});
