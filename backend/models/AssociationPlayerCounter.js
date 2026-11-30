/**
 * backend/models/AssociationPlayerCounter.js
 * Atomic per-year sequential counter for permanent Association Player IDs (e.g. 26CAVD001).
 */

const mongoose = require('mongoose');

const AssociationPlayerCounterSchema = new mongoose.Schema({
  year: { type: Number, required: true, unique: true, index: true },
  last_seq: { type: Number, default: 0 },
  updated_at: { type: Date, default: Date.now }
});

const AssociationPlayerCounter =
  mongoose.models.AssociationPlayerCounter ||
  mongoose.model('AssociationPlayerCounter', AssociationPlayerCounterSchema);

module.exports = { AssociationPlayerCounter, AssociationPlayerCounterSchema };

