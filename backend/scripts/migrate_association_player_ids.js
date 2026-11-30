/**
 * backend/scripts/migrate_association_player_ids.js
 * Idempotent migration script to assign permanent year-based Association Player IDs
 * (e.g. 26CAVD001) to existing players who do not yet have one.
 *
 * Usage: node backend/scripts/migrate_association_player_ids.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const db = require('../config/db');
const associationIdService = require('../services/associationIdService');

async function migrateAssociationPlayerIds({ closeOnFinish = true } = {}) {
  await db.initDb();
  const { User, Player } = db.models;

  // Ensure indexes exist cleanly
  try {
    await User.syncIndexes();
    await Player.syncIndexes();
  } catch (idxErr) {
    console.warn('⚠️ Index sync warning (continuing):', idxErr.message);
  }

  let migratedUsers = 0;
  let migratedPlayers = 0;
  let skippedUsers = 0;
  let skippedPlayers = 0;

  // 1. Sync counters for all years that already have assigned IDs
  const existingUsersWithId = await User.find({
    role: 'PLAYER',
    associationPlayerId: { $type: 'string', $ne: '' }
  }).select('id email associationPlayerId').lean();

  skippedUsers = existingUsersWithId.length;
  const yearMaxMap = new Map();
  const emailToAssocId = new Map();

  for (const u of existingUsersWithId) {
    const parsed = associationIdService.parseAssociationPlayerId(u.associationPlayerId);
    if (parsed) {
      yearMaxMap.set(parsed.year, Math.max(yearMaxMap.get(parsed.year) || 0, parsed.seq));
    }
    if (u.email) emailToAssocId.set(String(u.email).trim().toLowerCase(), u.associationPlayerId);
  }

  const existingPlayersWithId = await Player.find({
    associationPlayerId: { $type: 'string', $ne: '' }
  }).select('id email associationPlayerId').lean();

  skippedPlayers = existingPlayersWithId.length;
  for (const p of existingPlayersWithId) {
    const parsed = associationIdService.parseAssociationPlayerId(p.associationPlayerId);
    if (parsed) {
      yearMaxMap.set(parsed.year, Math.max(yearMaxMap.get(parsed.year) || 0, parsed.seq));
    }
    if (p.email && !emailToAssocId.has(String(p.email).trim().toLowerCase())) {
      emailToAssocId.set(String(p.email).trim().toLowerCase(), p.associationPlayerId);
    }
  }

  for (const [yr, maxSeq] of yearMaxMap.entries()) {
    await associationIdService.syncCounterFloor(yr, maxSeq);
  }

  // 2. Migrate PLAYER users missing associationPlayerId (oldest first)
  const usersToMigrate = await User.find({
    role: 'PLAYER',
    $or: [
      { associationPlayerId: { $exists: false } },
      { associationPlayerId: null },
      { associationPlayerId: '' }
    ]
  })
    .sort({ created_at: 1, _id: 1 })
    .select('id email created_at')
    .lean();

  for (const u of usersToMigrate) {
    const cleanEmail = String(u.email || '').trim().toLowerCase();
    let assocId = cleanEmail ? emailToAssocId.get(cleanEmail) : null;
    if (!assocId) {
      assocId = await associationIdService.generateNextAssociationPlayerId(u.created_at || new Date());
      if (cleanEmail) emailToAssocId.set(cleanEmail, assocId);
    }
    await User.collection.updateOne(
      { _id: u._id, $or: [{ associationPlayerId: { $exists: false } }, { associationPlayerId: null }, { associationPlayerId: '' }] },
      { $set: { associationPlayerId: assocId } }
    );
    migratedUsers++;
  }

  // 3. Migrate Player collection docs missing associationPlayerId
  const playersToMigrate = await Player.find({
    $or: [
      { associationPlayerId: { $exists: false } },
      { associationPlayerId: null },
      { associationPlayerId: '' }
    ]
  })
    .sort({ createdAt: 1, _id: 1 })
    .select('id email createdAt')
    .lean();

  for (const p of playersToMigrate) {
    const cleanEmail = String(p.email || '').trim().toLowerCase();
    let assocId = cleanEmail ? emailToAssocId.get(cleanEmail) : null;
    if (!assocId) {
      assocId = await associationIdService.generateNextAssociationPlayerId(p.createdAt || new Date());
      if (cleanEmail) emailToAssocId.set(cleanEmail, assocId);
    }
    await Player.collection.updateOne(
      { _id: p._id, $or: [{ associationPlayerId: { $exists: false } }, { associationPlayerId: null }, { associationPlayerId: '' }] },
      { $set: { associationPlayerId: assocId } }
    );
    migratedPlayers++;
  }

  const summary = {
    migratedUsers,
    migratedPlayers,
    skippedUsers,
    skippedPlayers
  };
  console.log('✅ [MIGRATION COMPLETE]', JSON.stringify(summary));

  if (closeOnFinish && db.mongoose?.connection?.readyState === 1) {
    await db.mongoose.disconnect();
  }
  return summary;
}

if (require.main === module) {
  migrateAssociationPlayerIds({ closeOnFinish: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { migrateAssociationPlayerIds };
