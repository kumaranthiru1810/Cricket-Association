/**
 * backend/services/associationIdService.js
 * Atomic year-based permanent Association Player ID generator (e.g. 26CAVD001).
 * Uses Asia/Kolkata timezone for registration-year calculation.
 */

const db = require('../config/db');

const ASSOCIATION_CODE = 'CAVD';
const TIMEZONE = 'Asia/Kolkata';

/**
 * Extract 4-digit calendar year in Asia/Kolkata timezone.
 * @param {Date|string|number} [date]
 * @returns {number}
 */
function getKolkataYear(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric'
  }).formatToParts(safeDate);
  const yearPart = parts.find((p) => p.type === 'year');
  const yr = yearPart ? Number(yearPart.value) : safeDate.getUTCFullYear();
  return Number.isFinite(yr) ? yr : new Date().getUTCFullYear();
}

/**
 * Format permanent Association Player ID: YY + CAVD + 3+ digit zero-padded sequence.
 * Examples: 26CAVD001, 26CAVD099, 26CAVD1000, 27CAVD001
 * @param {number} year
 * @param {number} seq
 * @returns {string}
 */
function formatAssociationPlayerId(year, seq) {
  const yy = String(year).slice(-2).padStart(2, '0');
  const seqNum = Math.max(1, Number(seq) || 1);
  const seqStr = String(seqNum).padStart(3, '0');
  return `${yy}${ASSOCIATION_CODE}${seqStr}`;
}

/**
 * Parse an Association Player ID into { year, seq } if valid.
 * @param {string} id
 * @returns {{ year: number, seq: number } | null}
 */
function parseAssociationPlayerId(id) {
  const m = String(id || '').trim().toUpperCase().match(/^(\d{2})CAVD(\d{3,})$/);
  if (!m) return null;
  const yy = Number(m[1]);
  const seq = Number(m[2]);
  if (!Number.isFinite(yy) || !Number.isFinite(seq) || seq < 1) return null;
  return { year: 2000 + yy, seq };
}

/**
 * Compute current maximum sequence already assigned in User & Player collections for a given year.
 * Used during counter bootstrap or migration so sequences never collide or reuse IDs.
 * @param {number} year
 * @returns {Promise<number>}
 */
async function getMaxExistingSequenceForYear(year) {
  await db.initDb();
  const yy = String(year).slice(-2).padStart(2, '0');
  const prefixRegex = new RegExp(`^${yy}${ASSOCIATION_CODE}\\d+$`, 'i');

  const [users, players] = await Promise.all([
    db.models.User.find({ associationPlayerId: prefixRegex }).select('associationPlayerId').lean(),
    db.models.Player.find({ associationPlayerId: prefixRegex }).select('associationPlayerId').lean()
  ]);

  let maxSeq = 0;
  for (const doc of [...(users || []), ...(players || [])]) {
    const parsed = parseAssociationPlayerId(doc.associationPlayerId);
    if (parsed && parsed.year === Number(year) && parsed.seq > maxSeq) {
      maxSeq = parsed.seq;
    }
  }
  return maxSeq;
}

/**
 * Ensure the atomic counter for `year` is at least `minSeq` (monotonically non-decreasing).
 * @param {number} year
 * @param {number} minSeq
 */
async function syncCounterFloor(year, minSeq) {
  await db.initDb();
  const safeMin = Math.max(0, Number(minSeq) || 0);
  await db.models.AssociationPlayerCounter.findOneAndUpdate(
    { year: Number(year) },
    {
      $max: { last_seq: safeMin },
      $set: { updated_at: new Date() }
    },
    { upsert: true, returnDocument: 'after' }
  );
}

/**
 * Atomically generate the next permanent Association Player ID for the given registration date.
 * Safe under concurrent registrations (MongoDB atomic $inc on per-year counter document).
 * @param {Date|string|number} [registrationDate]
 * @returns {Promise<string>}
 */
async function generateNextAssociationPlayerId(registrationDate = new Date()) {
  await db.initDb();
  const year = getKolkataYear(registrationDate);
  const { AssociationPlayerCounter } = db.models;

  // If counter document doesn't exist yet for this year, ensure it starts after any existing IDs
  const existingCounter = await AssociationPlayerCounter.findOne({ year }).lean();
  if (!existingCounter) {
    const maxExisting = await getMaxExistingSequenceForYear(year);
    if (maxExisting > 0) {
      await syncCounterFloor(year, maxExisting);
    }
  }

  const counterDoc = await AssociationPlayerCounter.findOneAndUpdate(
    { year },
    {
      $inc: { last_seq: 1 },
      $set: { updated_at: new Date() }
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  return formatAssociationPlayerId(year, counterDoc.last_seq);
}

module.exports = {
  ASSOCIATION_CODE,
  TIMEZONE,
  getKolkataYear,
  formatAssociationPlayerId,
  parseAssociationPlayerId,
  getMaxExistingSequenceForYear,
  syncCounterFloor,
  generateNextAssociationPlayerId
};
