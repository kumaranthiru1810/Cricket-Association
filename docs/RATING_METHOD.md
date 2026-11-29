# Player Performance & Career Rating Methodology (`RATING_FORMULA_VERSION = 2`)

## Overview
Player ratings are computed **automatically** from verified `COMPLETED` matches only (excluding `ABANDONED`, `NO_RESULT`, `CANCELLED`, and `POSTPONED` matches). Players with `0` completed matches (or only `DNB + DNBowl` non-wicketkeeper appearances) have `null` overall ratings (`—` in the UI).

- **No Fallback Path**: Career ratings (`getCareerRatings`) and leaderboards (`getRatingsLeaderboard`) read **only** from `PlayerMatchRating` (`verification_status: 'VERIFIED'`). There is no fallback to raw `InningsBatter`, `InningsBowler`, or `Player.stats`.
- **Leaderboard API vs UI**: `GET /api/players/leaderboards/ratings` (and `/api/player/leaderboards/ratings`) is implemented in the backend API; mobile UI leaderboard integration is currently pending.

---

## 1. Format Benchmarks (`backend/config/ratingBenchmarks.js`)
Each match scales `parRuns` and `parBallsPerWicket` proportionally by `overScale = scheduledOvers / standardOvers` (with `Math.max(4, ...)` floor; invalid/non-finite `overs_per_side` falls back to `standardOvers`). Multi-innings matches scale batting `parRuns` by `innings_batted`.

| Format | `standardOvers` | `parRuns` | `parSR` | `parEconomy` | `parBallsPerWicket` | `parDotRatio` |
|---|---:|---:|---:|---:|---:|---:|
| `T20` | 20 | 25.0 | 130.0 | 7.50 | 18.0 | 0.40 |
| `ONE_DAY` | 50 | 35.0 | 85.0 | 5.20 | 30.0 | 0.50 |
| `MULTI_DAY` | 90 | 45.0 | 55.0 | 3.20 | 42.0 | 0.70 |
| `T10` | 10 | 18.0 | 160.0 | 9.00 | 12.0 | 0.30 |
| `CUSTOM` | 20 | 25.0 | 120.0 | 7.50 | 20.0 | 0.40 |

---

## 2. Discipline Formulas (0.0 – 10.0)

### A. Batting Rating (`calculateMatchRating`)
- **Qualification**: `balls >= 6 || runs >= 10 || is_out === true`. Otherwise treated as `DNB` (`null`).
- **Base Components**:
  - **Run Volume (55%)**: `min(10.0, (max(0.01, runs / batParRuns))^0.75 * 5.5)`. Duck (`runs === 0 && is_out`): `0.5` if `balls <= 1`, else `1.5`.
  - **Strike Rate / Velocity (30%)**: Neutral `5.0` if `balls < 3`; otherwise `max(1.0, min(10.0, (SR / parSR) * 5.5))`.
  - **Boundary % (15%)**: `min(1.0, (fours * 4 + sixes * 6) / runs) * 10.0`.
- **Bonuses & Clamp**:
  - **Milestones** (par multiples): `>= 8x` (`+1.8`), `>= 6x` (`+1.4`), `>= 4x` (`+1.0`), `>= 3x` (`+0.8`), `>= 2x` (`+0.5`).
  - **Finish / Not-Out Bonus**: `+0.6` only if `!isOut` across **all** innings batted (`prev.is_out || b.is_out`) and `runs >= max(10, batParRuns * 0.6)`.
  - **Team Share Bonus**: `+0.8` if `runs / team_total_runs >= 0.40`, else `+0.4` if `>= 0.25`.
  - Final `batting_rating` clamped to `[0.0, 10.0]`.

### B. Bowling Rating (`calculateMatchRating`)
- **Qualification**: `legalBalls > 0 || oversBowled > 0`.
- **Base Components (50% Wickets / 40% Economy / 10% Dots)**:
  - **Wickets (50%)**: `expected = max(1.0, legalBalls / parBallsPerWicket)`. If `wickets === 0`: `3.5` (`3.0` if `decimalOvers >= 2.0`). Else `min(10.0, 5.5 * (wickets / expected)^0.75)`.
  - **Economy (40%)**: `rawEcon = max(1.0, min(10.0, 5.5 * (parEconomy / max(economy, 0.5))))`, blended by `econWeight = min(1.0, decimalOvers / 1.0)` toward neutral `5.5`.
  - **Dot Balls (10%)**: From legal `Delivery` records where `runs_batter + wides + no-balls === 0` (byes/leg-byes count as dots; falls back to `parDotRatio` when delivery data is unavailable). `dotScore = min(10.0, (dotRatio / parDotRatio) * 5.5)`.
- **Bonuses & Clamp**:
  - **Maiden Bonus**: `(maidens * 0.5) / expected`.
  - **Haul Bonus**: `+1.2` if `wickets >= 5 * expected`, `+0.6` if `>= 3 * expected`, `+0.3` if `>= 2 * expected`.
  - Final `bowling_rating` clamped to `[0.0, 10.0]`.

### C. Fielding Rating (`calculateMatchRating`)
- **Active Definition**: `totalDismissals > 0` (catches + direct/assisted run-outs + stumpings) OR `role === 'WICKETKEEPER'`. Inactive non-keepers receive `null`.
- **Fielding Rating**: `min(10.0, 5.0 + catches*1.8 + direct_hit_run_outs*3.5 + assisted_run_outs*2.0 + stumpings*2.5)`.
- **Additive Bonus (non-WICKETKEEPER)**: `min(1.0, catches*0.3 + direct_hit_run_outs*0.6 + assisted_run_outs*0.3 + stumpings*0.4)` added after weighted overall so fielding never lowers a rating.
- **WICKETKEEPER**: Uses `fielding` weight (`0.30`) directly in `activeWeightSum` when `fielding_rating` is available (no extra additive bonus).

### D. Match Impact Rating (`calculateMatchRating`)
- Computed when any of batting, bowling, or fielding is available:
  - `Base = 5.0`
  - `Team Won`: `+1.5` (no win bonus on tie/no-result)
  - `Player of the Match (POTM)`: `+2.5`
  - Clamped to `[0.0, 10.0]`. (Bat/Bowl `>= 6.5` and Dual `>= 6.0` Impact bonuses were removed in V2.)

---

## 3. Roles, Workload Weights & DNB Handling
- **Primary Role Weights (`ROLE_WEIGHTS`)**:
  - `BATSMAN`: Bat `0.70`, Bowl `0.00`, Field `0.15` *(additive)*, Impact `0.15`
  - `BOWLER`: Bat `0.00`, Bowl `0.70`, Field `0.15` *(additive)*, Impact `0.15`
  - `ALL_ROUNDER`: Bat `0.40`, Bowl `0.40`, Field `0.10` *(additive)*, Impact `0.10` (`+0.4` synergy if `rBat >= 6.0 && rBowl >= 6.0`)
  - `WICKETKEEPER`: Bat `0.55`, Bowl `0.00`, Field `0.30` *(in `activeWeightSum`)*, Impact `0.15`
- **Workload-Based Secondary Weight**:
  - Secondary discipline receives `0.40 * workload` without changing the player's role:
    - `bowlingWorkload = min(1, decimalOvers / (standardOvers / 5))`
    - `battingWorkload = min(1, batBalls / ((parRuns / parSR) * 100))`
- **Renormalization & `DNB + DNBowl`**:
  - `normalizedScore = weightedScoreSum / activeWeightSum`.
  - If **both** `batting_rating === null` and `bowling_rating === null` (`DNB + DNBowl`), `overall_rating = null` (excluded from career average, leaderboard, and matches count), **except** `WICKETKEEPER` with `fielding_rating !== null`.

---

## 4. Data-Quality Guard
Applied inside `calculateMatchRating` before scoring:
- **Batter**: `balls <= scheduledOvers * 6 * innings_batted` (`MULTI_DAY` exempt); `runs <= 7 * balls + 20`; `runs <= team_total_runs` (when known); `fours*4 + sixes*6 <= runs`.
- **Bowler**: `decimalOvers <= scheduledOvers` (`MULTI_DAY` exempt); `runs_conceded <= 7 * legalBalls + 30`; `wickets <= 10`.
- **On Failure**: Failed discipline becomes `null`, `data_quality_flag = true`, `data_quality_reasons` recorded, warning logged (never throws).
- **Exclusions**: Flagged rows are excluded from `getCareerRatings`, shrinkage priors, `getRatingsLeaderboard`, `_syncPlayerCareerStats`, `getPlayerForm`, and `RATING_UPDATED` notifications. `getPlayerMatchRatings` returns flagged rows with `data_quality_flag: true` so the UI can warn.

---

## 5. Career Aggregation, Shrinkage, Confidence & Leaderboard
- **Recency Weighting**: Latest `5` verified non-flagged matches receive `1.25x` weight vs `1.0x` for older matches across `overall_rating`, `components.*`, and `formats.*`.
- **Bayesian Shrinkage**: `((n * rawAvg) + (5 * prior)) / (n + 5)` (`BAYESIAN_K = 5`). `prior` is the per-format average of verified, non-flagged rows if that format has `>= 30` (`PRIOR_MIN_SAMPLE`) rated matches; otherwise `DEFAULT_PRIOR = 5.5`.
- **Confidence Calibration**: `0` = `No Data`, `1–4` = `Provisional`, `5–9` = `Developing`, `10+` = `Established`.
- **Filters & Leaderboard**: `getCareerRatings` supports `format` and `tournamentId` filters (`60s` TTL cache). `getRatingsLeaderboard` requires `>= 3` (`LEADERBOARD_MIN_MATCHES`) rated matches.

---

## 6. Recalculation Triggers
1. **Live Match Completion / Edit**: `enqueueMatchRatingRecalculation` (`notify: true`, never notifies for `data_quality_flag: true`).
2. **Manual Admin Recalculation**: `POST /api/players/matches/:matchId/recalculate-ratings` (`notify: false`).
3. **Startup & Nightly Reconciliation**: `reconcileCompletedMatchRatings` (`notify: false`) runs ~60s after server startup and every 24h (`NODE_ENV !== 'test'`), processing completed matches missing `PlayerMatchRating` rows or with `rating_formula_version < 2`.

---

## 7. Complete Constants Reference

| Constant | Value | File |
|---|---|---|
| `RATING_FORMULA_VERSION` | `2` | `backend/config/ratingBenchmarks.js` |
| `FORMAT_BENCHMARKS.T20` | `20 ov, 25 runs, 130 SR, 7.50 econ, 18 BPW, 0.40 dot` | `backend/config/ratingBenchmarks.js` |
| `FORMAT_BENCHMARKS.ONE_DAY` | `50 ov, 35 runs, 85 SR, 5.20 econ, 30 BPW, 0.50 dot` | `backend/config/ratingBenchmarks.js` |
| `FORMAT_BENCHMARKS.MULTI_DAY` | `90 ov, 45 runs, 55 SR, 3.20 econ, 42 BPW, 0.70 dot` | `backend/config/ratingBenchmarks.js` |
| `FORMAT_BENCHMARKS.T10` | `10 ov, 18 runs, 160 SR, 9.00 econ, 12 BPW, 0.30 dot` | `backend/config/ratingBenchmarks.js` |
| `FORMAT_BENCHMARKS.CUSTOM` | `20 ov, 25 runs, 120 SR, 7.50 econ, 20 BPW, 0.40 dot` | `backend/config/ratingBenchmarks.js` |
| `ROLE_WEIGHTS.BATSMAN` | `bat 0.70, bowl 0.00, field 0.15, impact 0.15` | `backend/config/ratingBenchmarks.js` |
| `ROLE_WEIGHTS.BOWLER` | `bat 0.00, bowl 0.70, field 0.15, impact 0.15` | `backend/config/ratingBenchmarks.js` |
| `ROLE_WEIGHTS.ALL_ROUNDER` | `bat 0.40, bowl 0.40, field 0.10, impact 0.10` | `backend/config/ratingBenchmarks.js` |
| `ROLE_WEIGHTS.WICKETKEEPER` | `bat 0.55, bowl 0.00, field 0.30, impact 0.15` | `backend/config/ratingBenchmarks.js` |
| `WORKLOAD_WEIGHT_CONFIG.SECONDARY_MAX_WEIGHT` | `0.40` | `backend/config/ratingBenchmarks.js` |
| `WORKLOAD_WEIGHT_CONFIG.BOWLING_FULL_WORKLOAD_OVERS_DIVISOR` | `5` | `backend/config/ratingBenchmarks.js` |
| `BATTING_COMPONENT_WEIGHTS` | `RUN_VOLUME 0.55, VELOCITY 0.30, BOUNDARY 0.15` | `backend/config/ratingBenchmarks.js` |
| `BOWLING_COMPONENT_WEIGHTS` | `WICKETS 0.50, ECONOMY 0.40, DOTS 0.10` | `backend/config/ratingBenchmarks.js` |
| `BOWLING_WICKET_SCALING` | `ZERO 3.5, ZERO_2OV 3.0, MIN_OV 2.0, PAR 5.5, PWR 0.75, MAIDEN 0.5, HAUL 2w/3w/5w = 0.3/0.6/1.2` | `backend/config/ratingBenchmarks.js` |
| `IMPACT_BONUSES` | `BASE 5.0, TEAM_WON 1.5, POTM 2.5` | `backend/config/ratingBenchmarks.js` |
| `ALL_ROUNDER_SYNERGY_BONUS` | `0.4` | `backend/config/ratingBenchmarks.js` |
| `DATA_QUALITY_LIMITS` | `MAX_RUNS_PER_BALL 7, BAT_TOL 20, BOWL_TOL 30, MAX_WKTS 10` | `backend/config/ratingBenchmarks.js` |
| `CAREER_CONFIG` | `RECENCY_MATCHES 5, MULT 1.25, BAYESIAN_K 5, DEFAULT_PRIOR 5.5, PRIOR_MIN_SAMPLE 30, LEADERBOARD_MIN_MATCHES 3` | `backend/config/ratingBenchmarks.js` |
| `CONFIDENCE_THRESHOLDS` | `PROVISIONAL 1, DEVELOPING 5, ESTABLISHED 10` | `backend/config/ratingBenchmarks.js` |
| `CAREER_RATINGS_CACHE_TTL_MS` | `60000` (60s) | `backend/services/playerRatingService.js` |
| `STARTUP_RECONCILE_MS` / `NIGHTLY_MS` | `60000` (60s) / `86400000` (24h) | `backend/server.js` |
