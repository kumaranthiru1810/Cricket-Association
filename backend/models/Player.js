/**
 * backend/models/Player.js
 * Player & PlayerMatchRating Mongoose Models
 */

const mongoose = require('mongoose');

const PlayerSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  associationPlayerId: { type: String, default: undefined, immutable: true },
  team_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  email: { type: String, default: null, lowercase: true, trim: true, index: true },
  phone: { type: String, default: null },
  mobile: { type: String, default: null },
  aadhaar: { type: String, default: null },
  password_hash: { type: String, default: null },
  role: { type: String, enum: ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER'], default: 'BATTER' },
  is_captain: { type: Boolean, default: false },
  is_wicket_keeper: { type: Boolean, default: false },
  aadhaar_card_image: { type: String, default: null },
  bonafide_certificate_image: { type: String, default: null },
  offer_letter_image: { type: String, default: null },
  transfer_remark: { type: String, default: '' },
  acknowledge_letter: { type: String, default: null },
  jersey_number: { type: Number, default: 0 },
  batting_style: { type: String, default: 'Right Hand Bat' },
  bowling_style: { type: String, default: 'Right Arm Medium' },
  photo: { type: String, default: null },
  image_path: { type: String, default: null },
  photo_phash: { type: String, default: null, index: true },
  photo_verification_status: {
    type: String,
    enum: ['VERIFIED', 'PENDING_REVIEW', 'REJECTED', 'NONE'],
    default: 'NONE',
    index: true
  },
  photo_verification_reason: { type: String, default: '' },
  photo_verified_by: { type: String, default: null },
  photo_verified_at: { type: Date, default: null },
  photo_verification_history: [{
    status: { type: String, default: 'PENDING_REVIEW' },
    reason: { type: String, default: '' },
    actor: { type: String, default: '' },
    actor_role: { type: String, default: 'SYSTEM' },
    photo: { type: String, default: null },
    timestamp: { type: Date, default: Date.now }
  }],
  photo_status: {
    type: String,
    enum: ['PENDING', 'AUTO_PASS', 'NEEDS_REVIEW', 'REJECTED', 'APPROVED'],
    default: 'PENDING',
    index: true
  },
  photo_checks: {
    type: {
      faceCount: { type: Number, default: null },
      faceScore: { type: Number, default: null },
      faceSizeRatio: { type: Number, default: null },
      yaw: { type: Number, default: null },
      pitch: { type: Number, default: null },
      blurScore: { type: Number, default: null },
      brightness: { type: Number, default: null },
      nsfwScore: { type: Number, default: null },
      antispoofScore: { type: Number, default: null },
      livenessScore: { type: Number, default: null },
      reasons: { type: [String], default: [] }
    },
    select: false,
    default: undefined
  },
  photo_reviewed_by: { type: String, default: null },
  photo_reviewed_at: { type: Date, default: null },
  photo_reject_reason: { type: String, default: '' },
  face_embedding: { type: [Number], select: false, default: undefined },
  photo_reupload_attempts_today: { type: Number, default: 0 },
  photo_reupload_date: { type: String, default: null },
  status: { type: String, default: 'ACTIVE' },
  suspend_reason: { type: String, default: null },
  suspend_from: { type: Date, default: null },
  suspend_to: { type: Date, default: null },
  stats: {
    matches: { type: Number, default: 0 },
    innings: { type: Number, default: 0 },
    not_outs: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    fifties: { type: Number, default: 0 },
    hundreds: { type: Number, default: 0 },
    highest_score: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    overs: { type: Number, default: 0 },
    maidens: { type: Number, default: 0 },
    runs_conceded: { type: Number, default: 0 },
    catches: { type: Number, default: 0 },
    stumpings: { type: Number, default: 0 },
    run_outs: { type: Number, default: 0 },
    potm_awards: { type: Number, default: 0 },
    economy: { type: Number, default: 0 },
    best_bowling: { type: String, default: null },
    best_bowling_wickets: { type: Number, default: 0 },
    best_bowling_runs: { type: Number, default: 0 }
  },
  team_membership_history: [{
    team_id: { type: String, required: true },
    team_name: { type: String, default: '' },
    season: { type: String, default: '' },
    role: { type: String, default: 'BATTER' },
    joined_at: { type: Date, default: Date.now },
    left_at: { type: Date, default: null },
    is_current: { type: Boolean, default: true }
  }],
  tournament_history: [{
    tournament_id: { type: String, required: true },
    tournament_name: { type: String, default: '' },
    season: { type: String, default: '' },
    team_id: { type: String, default: '' },
    team_name: { type: String, default: '' },
    matches: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    potm_count: { type: Number, default: 0 }
  }]
}, { timestamps: true });

const PlayerMatchRatingSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  player_id: { type: String, required: true, index: true },
  player_name: { type: String, default: '' },
  match_id: { type: String, required: true, index: true },
  tournament_id: { type: String, default: null },
  tournament_name: { type: String, default: '' },
  match_date: { type: Date, default: Date.now },
  format: { type: String, enum: ['T20', 'ONE_DAY', 'MULTI_DAY', 'T10', 'CUSTOM'], default: 'T20' },
  role: { type: String, enum: ['BATSMAN', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER'], default: 'BATSMAN' },
  batting_rating: { type: Number, default: null },
  bowling_rating: { type: Number, default: null },
  fielding_rating: { type: Number, default: null },
  impact_rating: { type: Number, default: null },
  overall_rating: { type: Number, default: null },
  component_availability: {
    batting: { type: Boolean, default: false },
    bowling: { type: Boolean, default: false },
    fielding: { type: Boolean, default: false },
    impact: { type: Boolean, default: false }
  },
  match_stats: {
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    strike_rate: { type: Number, default: 0 },
    is_out: { type: Boolean, default: false },
    dismissal_text: { type: String, default: '' },
    overs: { type: Number, default: 0 },
    balls_bowled: { type: Number, default: 0 },
    maidens: { type: Number, default: 0 },
    runs_conceded: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    economy: { type: Number, default: 0 },
    catches: { type: Number, default: 0 },
    run_outs: { type: Number, default: 0 },
    stumpings: { type: Number, default: 0 }
  },
  calculation_version: { type: String, default: 'v2.0' },
  rating_formula_version: { type: Number, default: 1 },
  data_quality_flag: { type: Boolean, default: false, index: true },
  data_quality_reasons: { type: [String], default: [] },
  contributions: {
    type: {
      batting: { type: Number, default: 0 },
      bowling: { type: Number, default: 0 },
      impact: { type: Number, default: 0 },
      fielding_bonus: { type: Number, default: 0 },
      synergy: { type: Number, default: 0 },
      clamp_adjustment: { type: Number, default: 0 }
    },
    default: null
  },
  verification_status: { type: String, enum: ['VERIFIED', 'PROVISIONAL', 'INVALIDATED'], default: 'VERIFIED' },
  calculated_at: { type: Date, default: Date.now }
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

PlayerMatchRatingSchema.index({ player_id: 1, match_id: 1 }, { unique: true });
PlayerMatchRatingSchema.index({ player_id: 1, match_date: -1 });
PlayerMatchRatingSchema.index({ format: 1, overall_rating: -1 });

PlayerSchema.index(
  { associationPlayerId: 1 },
  { unique: true, partialFilterExpression: { associationPlayerId: { $type: 'string' } } }
);

const Player = mongoose.models.Player || mongoose.model('Player', PlayerSchema);
const PlayerMatchRating = mongoose.models.PlayerMatchRating || mongoose.model('PlayerMatchRating', PlayerMatchRatingSchema);

module.exports = {
  Player,
  PlayerSchema,
  PlayerMatchRating,
  PlayerMatchRatingSchema
};

