import { Platform } from 'react-native';

export const OVERVIEW_COLORS = {
  pageBg: '#FBFAF5',
  surface: '#FFFFFF',
  border: '#E9E4D2',
  trackMuted: '#EFECE1',
  accent: '#F5B800',
  accentDarkText: '#8A6400',
  accentSoft: '#FEF7DF',
  ink: '#171717',
  grey: '#5B5B5B',
  red: '#C62828',
  redSoft: '#FFF8F8',
};

export const OVERVIEW_FONTS = {
  body: Platform.select({ web: '"Inter", system-ui, -apple-system, sans-serif', default: 'System' }),
  heading: Platform.select({ web: '"Space Grotesk", system-ui, -apple-system, sans-serif', default: 'System' }),
};

export interface EstimatedRange {
  low: number;
  high: number;
  n: number;
}

export function computeEstimatedRange(
  matchRatings: Array<{ overall_rating?: number | null; raw_rating?: number | null; data_quality_flag?: boolean }>,
  overall: number | null | undefined
): EstimatedRange | null {
  if (overall === null || overall === undefined || !Number.isFinite(Number(overall))) return null;
  const vals = (matchRatings || [])
    .filter((m) => !m?.data_quality_flag)
    .map((m) => (m.overall_rating !== undefined ? m.overall_rating : m.raw_rating))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const n = vals.length;
  if (n < 2) return null;

  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const variance = vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1);
  const stdev = Math.sqrt(variance);
  const margin = (1.96 * stdev) / Math.sqrt(n);

  const center = Number(overall);
  const low = Math.max(0, Math.min(10, Number((center - margin).toFixed(1))));
  const high = Math.max(0, Math.min(10, Number((center + margin).toFixed(1))));
  return { low, high, n };
}

export interface KpiSparklines {
  matches: number[];
  runs: number[];
  wickets: number[];
  batAvg: number[];
  strikeRate: number[];
  economy: number[];
}

/**
 * Computes chronological sparkline series from real non-flagged PlayerMatchRating rows.
 * Series with < 2 points are returned empty so the UI hides fake lines.
 */
export function computeKpiSparklines(matchRatingDocs: any[]): KpiSparklines {
  const cleanChrono = [...(matchRatingDocs || [])]
    .filter((r) => !r?.data_quality_flag && r?.overall_rating !== null && r?.overall_rating !== undefined)
    .sort((a, b) => new Date(a.match_date || 0).getTime() - new Date(b.match_date || 0).getTime());

  if (cleanChrono.length < 2) {
    return { matches: [], runs: [], wickets: [], batAvg: [], strikeRate: [], economy: [] };
  }

  const matchesSeries: number[] = [];
  const runsSeries: number[] = [];
  const wicketsSeries: number[] = [];
  const batAvgSeries: number[] = [];
  const srSeries: number[] = [];
  const econSeries: number[] = [];

  let cumMatches = 0;
  let cumRuns = 0;
  let cumBallsFaced = 0;
  let cumOuts = 0;
  let cumWickets = 0;
  let cumRunsConceded = 0;
  let cumBallsBowled = 0;

  for (const r of cleanChrono) {
    const s = r.match_stats || {};
    cumMatches += 1;
    matchesSeries.push(cumMatches);

    if (r.component_availability?.batting) {
      cumRuns += Number(s.runs || 0);
      cumBallsFaced += Number(s.balls || 0);
      if (s.is_out) cumOuts += 1;
      runsSeries.push(cumRuns);
      batAvgSeries.push(cumOuts > 0 ? Number((cumRuns / cumOuts).toFixed(1)) : cumRuns);
      if (cumBallsFaced > 0) {
        srSeries.push(Number(((cumRuns / cumBallsFaced) * 100).toFixed(1)));
      }
    }

    if (r.component_availability?.bowling) {
      cumWickets += Number(s.wickets || 0);
      cumRunsConceded += Number(s.runs_conceded || 0);
      const bBowled = Number(s.balls_bowled || 0) || Math.round(Number(s.overs || 0) * 6);
      cumBallsBowled += bBowled;
      wicketsSeries.push(cumWickets);
      if (cumBallsBowled > 0) {
        econSeries.push(Number(((cumRunsConceded / cumBallsBowled) * 6).toFixed(2)));
      }
    }
  }

  return {
    matches: matchesSeries.length >= 2 ? matchesSeries : [],
    runs: runsSeries.length >= 2 ? runsSeries : [],
    wickets: wicketsSeries.length >= 2 ? wicketsSeries : [],
    batAvg: batAvgSeries.length >= 2 ? batAvgSeries : [],
    strikeRate: srSeries.length >= 2 ? srSeries : [],
    economy: econSeries.length >= 2 ? econSeries : [],
  };
}

export type OverviewMockScenario =
  | 'no_matches'
  | 'one_match'
  | 'three_matches'
  | 'twelve_matches'
  | 'flagged_row'
  | 'api_error'
  | 'slow_api'
  | 'photo_rejected'
  | 'photo_under_review'
  | 'photo_approved'
  | 'district_below'
  | 'district_above';

/**
 * Dev-only mock data for visual verification. Returns null in production builds.
 */
export function getOverviewMockData(scenario: OverviewMockScenario | null) {
  if (!__DEV__ || !scenario) return null;

  const baseProfile = {
    id: 'PLY-2026-014',
    name: 'LLKL',
    role: 'Batsman',
    status: 'Approved',
    photo: null,
    photo_verification_status: scenario === 'photo_under_review' ? 'PENDING' : scenario === 'photo_approved' ? 'VERIFIED' : 'REJECTED',
    photo_verification_reason: scenario === 'photo_rejected' || scenario === 'no_matches' || scenario === 'twelve_matches' ? 'Passport photo rejected' : '',
    mobile: '9876543210',
    email: 'llkl@example.com',
    clubChoice: 'Virudhunagar Cricket Club',
    battingStyle: 'Right-Handed Batsman',
  };

  const nextMatch = {
    id: 'M-NEXT-1',
    status: 'SCHEDULED',
    teamA: 'Virudhunagar',
    teamB: 'Sivakasi',
    matchDate: '2026-12-05T09:00:00Z',
    venue: 'Virudhunagar District Ground',
  };

  if (scenario === 'no_matches' || scenario === 'photo_rejected' || scenario === 'photo_under_review' || scenario === 'photo_approved') {
    return {
      profile: baseProfile,
      careerRatings: {
        overall_rating: null,
        raw_overall: null,
        shrinkage_adjustment: null,
        confidence: 'No Data',
        matches_count: 0,
        components: { batting: null, bowling: null, fielding: null, impact: null },
        contributions: null,
        contributions_coverage: 0,
        contributions_count: 0,
      },
      matchRatings: [],
      matches: [nextMatch],
      statistics: { matches: 0, runs: 0, wickets: 0, battingAvg: 0, strikeRate: 0, economy: 0 },
      districtBenchmarks: { format: 'ALL', sample_count: 6, overall_avg: null, components_median: { batting: null, bowling: null, fielding: null, impact: null } },
      simulateError: false,
    };
  }

  const makeMatch = (idx: number, ov: number, bat: number | null, bowl: number | null, field: number | null, imp: number, opp: string, fmt = 'T20', flagged = false) => ({
    match_id: `M${idx}`,
    format: fmt,
    opponent: opp,
    tournament_name: opp,
    match_date: new Date(Date.now() - (12 - idx) * 86400000).toISOString(),
    role: 'BATSMAN',
    batting_rating: bat,
    bowling_rating: bowl,
    fielding_rating: field,
    impact_rating: imp,
    overall_rating: ov,
    data_quality_flag: flagged,
    component_availability: { batting: bat !== null, bowling: bowl !== null, fielding: field !== null, impact: true },
    match_stats: {
      runs: bat !== null ? Math.round(bat * 4.5) : 0,
      balls: bat !== null ? 24 : 0,
      is_out: idx % 3 !== 0,
      wickets: bowl !== null ? 1 : 0,
      runs_conceded: bowl !== null ? 22 : 0,
      overs: bowl !== null ? 3 : 0,
      balls_bowled: bowl !== null ? 18 : 0,
    },
    contributions: {
      batting: bat !== null ? Number((ov * 0.52).toFixed(2)) : 0,
      bowling: bowl !== null ? Number((ov * 0.28).toFixed(2)) : 0,
      impact: Number((ov * 0.14).toFixed(2)),
      fielding_bonus: 0.4,
      synergy: 0,
      clamp_adjustment: 0,
    },
  });

  const twelveMatches = [
    makeMatch(12, 7.4, 7.8, 6.1, 6.8, 5.0, 'Sivakasi', 'T20'),
    makeMatch(11, 7.7, 8.0, null, 6.8, 6.5, 'Rajapalayam', 'T20'),
    makeMatch(10, 6.4, 2.1, 6.4, 5.0, 5.0, 'Srivilliputhur', 'T20'),
    makeMatch(9, 7.8, 7.2, null, 5.0, 6.5, 'Aruppukottai', 'T10'),
    makeMatch(8, 8.0, 8.2, 6.5, 6.8, 6.5, 'Virudhunagar', 'T20'),
    makeMatch(7, 7.2, 7.5, null, 5.0, 6.5, 'Sattur', 'T20'),
    makeMatch(6, 7.3, 7.1, 6.2, 5.0, 5.0, 'Watrap', 'T20'),
    makeMatch(5, 6.2, 5.9, null, 5.0, 5.0, 'Kariapatti', 'T20'),
    makeMatch(4, 6.5, 6.4, null, 6.8, 5.0, 'Sivakasi', 'T20'),
    makeMatch(3, 5.8, 5.5, null, 5.0, 5.0, 'Rajapalayam', 'T20'),
    makeMatch(2, 6.9, 7.0, null, 5.0, 6.5, 'Aruppukottai', 'T20'),
    makeMatch(1, 7.5, 7.4, null, 6.8, 6.5, 'Sattur', 'T20'),
  ];

  const count = scenario === 'one_match' ? 1 : scenario === 'three_matches' ? 3 : 12;
  let selected = twelveMatches.slice(0, count);
  if (scenario === 'flagged_row') {
    selected = [
      makeMatch(99, 9.8, 10.0, null, 6.8, 6.5, 'Dummy Flagged', 'T20', true),
      ...twelveMatches.slice(0, 3),
    ];
  }

  const confidence = count >= 10 ? 'Established' : count >= 5 ? 'Developing' : 'Provisional';
  const showDistrict = scenario === 'twelve_matches' || scenario === 'district_above';

  return {
    profile: baseProfile,
    careerRatings: {
      overall_rating: count === 1 ? 6.1 : count === 3 ? 6.8 : 7.4,
      raw_overall: 7.4,
      raw_overall_rating: 7.4,
      shrinkage_adjustment: count === 1 ? -1.3 : count === 3 ? -0.6 : 0.0,
      confidence,
      matches_count: count,
      components: { batting: 7.6, bowling: 6.4, fielding: 6.8, impact: 5.9 },
      contributions: { batting: 3.9, bowling: 2.2, impact: 0.9, fielding_bonus: 0.4, synergy: 0, clamp_adjustment: 0 },
      contributions_coverage: 1,
      contributions_count: count,
    },
    matchRatings: selected,
    matches: [nextMatch],
    statistics: { matches: count, runs: count === 12 ? 318 : count * 32, wickets: count === 12 ? 9 : count, battingAvg: 28.9, strikeRate: 121, economy: 7.4 },
    districtBenchmarks: showDistrict
      ? { format: 'T20', sample_count: 35, overall_avg: 5.5, components_median: { batting: 6.0, bowling: 5.4, fielding: 5.2, impact: 5.0 } }
      : { format: 'T20', sample_count: 12, overall_avg: null, components_median: { batting: null, bowling: null, fielding: null, impact: null } },
    simulateError: scenario === 'api_error',
    simulateSlow: scenario === 'slow_api',
  };
}

