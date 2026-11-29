/**
 * backend/config/ratingBenchmarks.js
 * Format-specific par benchmarks, role weights, workload scaling, and career calibration constants.
 */

const RATING_FORMULA_VERSION = 2;

const FORMAT_BENCHMARKS = {
  T20: {
    standardOvers: 20,
    parSR: 130.0,
    parRuns: 25.0,
    parEconomy: 7.50,
    parBallsPerWicket: 18.0,
    parDotRatio: 0.40
  },
  ONE_DAY: {
    standardOvers: 50,
    parSR: 85.0,
    parRuns: 35.0,
    parEconomy: 5.20,
    parBallsPerWicket: 30.0,
    parDotRatio: 0.50
  },
  MULTI_DAY: {
    standardOvers: 90,
    parSR: 55.0,
    parRuns: 45.0,
    parEconomy: 3.20,
    parBallsPerWicket: 42.0,
    parDotRatio: 0.70
  },
  T10: {
    standardOvers: 10,
    parSR: 160.0,
    parRuns: 18.0,
    parEconomy: 9.00,
    parBallsPerWicket: 12.0,
    parDotRatio: 0.30
  },
  CUSTOM: {
    standardOvers: 20,
    parSR: 120.0,
    parRuns: 25.0,
    parEconomy: 7.50,
    parBallsPerWicket: 20.0,
    parDotRatio: 0.40
  }
};

const ROLE_WEIGHTS = {
  BATSMAN: { batting: 0.70, bowling: 0.00, fielding: 0.15, impact: 0.15 },
  BOWLER: { batting: 0.00, bowling: 0.70, fielding: 0.15, impact: 0.15 },
  ALL_ROUNDER: { batting: 0.40, bowling: 0.40, fielding: 0.10, impact: 0.10 },
  WICKETKEEPER: { batting: 0.55, bowling: 0.00, fielding: 0.30, impact: 0.15 }
};

const WORKLOAD_WEIGHT_CONFIG = {
  SECONDARY_MAX_WEIGHT: 0.40,
  BOWLING_FULL_WORKLOAD_OVERS_DIVISOR: 5
};

const BATTING_COMPONENT_WEIGHTS = {
  RUN_VOLUME: 0.55,
  VELOCITY: 0.30,
  BOUNDARY: 0.15
};

const BOWLING_COMPONENT_WEIGHTS = {
  WICKETS: 0.50,
  ECONOMY: 0.40,
  DOTS: 0.10
};

const BOWLING_WICKET_SCALING = {
  ZERO_WICKETS_BASE: 3.5,
  ZERO_WICKETS_2OV_BASE: 3.0,
  ZERO_WICKETS_MIN_OVERS: 2.0,
  PAR_SCORE: 5.5,
  WICKET_POWER: 0.75,
  MAIDEN_BONUS_PER_MAIDEN: 0.5,
  HAUL_MULT_2W: 2.0,
  HAUL_MULT_3W: 3.0,
  HAUL_MULT_5W: 5.0,
  HAUL_BONUS_2W: 0.3,
  HAUL_BONUS_3W: 0.6,
  HAUL_BONUS_5W: 1.2
};

const IMPACT_BONUSES = {
  BASE: 5.0,
  TEAM_WON: 1.5,
  POTM: 2.5
};

const ALL_ROUNDER_SYNERGY_BONUS = 0.4;

const DATA_QUALITY_LIMITS = {
  MAX_RUNS_PER_BALL: 7,
  BATTER_EXTRA_RUNS_TOLERANCE: 20,
  BOWLER_EXTRA_RUNS_TOLERANCE: 30,
  MAX_WICKETS_PER_MATCH: 10
};

const CAREER_CONFIG = {
  RECENCY_MATCHES: 5,
  RECENCY_MULTIPLIER: 1.25,
  BAYESIAN_K: 5,
  DEFAULT_PRIOR: 5.5,
  PRIOR_MIN_SAMPLE: 30,
  LEADERBOARD_MIN_MATCHES: 3,
  DISTRICT_BENCHMARK_MIN_SAMPLE: 30,
  DISTRICT_BENCHMARK_CACHE_TTL_MS: 5 * 60 * 1000
};

const CONFIDENCE_THRESHOLDS = {
  PROVISIONAL_MIN_MATCHES: 1,
  DEVELOPING_MIN_MATCHES: 5,
  ESTABLISHED_MIN_MATCHES: 10
};

module.exports = {
  RATING_FORMULA_VERSION,
  FORMAT_BENCHMARKS,
  ROLE_WEIGHTS,
  WORKLOAD_WEIGHT_CONFIG,
  BATTING_COMPONENT_WEIGHTS,
  BOWLING_COMPONENT_WEIGHTS,
  BOWLING_WICKET_SCALING,
  IMPACT_BONUSES,
  ALL_ROUNDER_SYNERGY_BONUS,
  DATA_QUALITY_LIMITS,
  CAREER_CONFIG,
  CONFIDENCE_THRESHOLDS
};
