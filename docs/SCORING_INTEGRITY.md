# Scoring Result & Innings Integrity Architecture

## Single Source of Truth (`backend/services/scoring/resultService.js`)
- **`computeMatchResult(match, innings1, innings2, teams)`** returns:
  - `winner_id`: winning team ID, `'TIE'`, or `'NO_RESULT'`
  - `result_summary`: formatted official result string (e.g. `"Lions won by 9 runs"`, `"Tigers won by 5 wickets"`, `"Match Tied"`)
  - `margin_type`: `'RUNS' | 'WICKETS' | 'TIE' | 'NO_RESULT'`
  - `margin`: numeric runs or wickets margin (wickets margin uses `getMaxWicketsForInnings(innings, match)` = `squadSize - 1`, not hardcoded 10)
  - `super_over_needed`: `boolean`
- Used by `deliveryService.js`, `inningsService.js` (`endInnings`, `endMatch`, `correctMatchResult`), and `cricketRulesEngine.js` (`determineMatchResult`).

## Innings Totals Verification & Repair
- **`verifyInningsTotals(matchId, { repair: true, logAudit: true })`**:
  - Sums `Delivery` records (`runs_batter + runs_extras`, wickets, legal balls) per `Innings` and compares against `Innings.total_runs`, `Innings.wickets`, `Innings.overs`, and `Innings.balls`.
  - On mismatch: logs an error, writes an `AuditLog` (`action: 'INNINGS_TOTALS_MISMATCH'`), repairs `Innings` totals from deliveries, and recomputes `Match.result_summary` / `winner_id`.
  - Runs automatically on match completion, in the nightly job (`server.js`), and on-demand via `GET /api/admin/matches/integrity-mismatches?runCheck=true`.

## Player of the Match (POTM)
- `GET /api/scorer/matches/:matchId/potm-candidates`: returns players from both teams with match ratings (highest rated pre-selected as suggestion).
- `POST /api/scorer/matches/:matchId/potm` and `POST /api/admin/matches/:matchId/potm`: saves `potm_player_id` / `potm_player_name` and triggers idempotent background `recalculateMatchRatings(matchId)`.

