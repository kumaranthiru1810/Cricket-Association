/**
 * utils/ratingHelpers.js
 * Shared helpers for rating & test-match filtering.
 */

const TEST_MATCH_KEYWORD_REGEX = /TEST|DEMO|PHASE3\s+LIVE\s+UI\s+CUP/i;

function isTestMatch({ match_id, id, tournament_name } = {}) {
  return TEST_MATCH_KEYWORD_REGEX.test(`${match_id || id || ''} ${tournament_name || ''}`);
}

module.exports = {
  TEST_MATCH_KEYWORD_REGEX,
  isTestMatch
};

