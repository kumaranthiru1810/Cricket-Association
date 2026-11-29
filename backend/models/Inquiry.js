/**
 * backend/models/Inquiry.js
 * Secretariat Contact / Inquiry Mongoose Model
 */

const mongoose = require('mongoose');

const InquirySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  fullName: { type: String, required: true, trim: true, maxlength: 100 },
  topic: { type: String, required: true, trim: true, maxlength: 150 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['UNREAD', 'READ'], default: 'UNREAD' },
  readAt: { type: Date, default: null },
  readBy: { type: String, default: null }
}, { timestamps: true });

InquirySchema.index({ status: 1, createdAt: -1 });
InquirySchema.index({ createdAt: -1 });

const Inquiry = mongoose.models.Inquiry || mongoose.model('Inquiry', InquirySchema);

module.exports = { Inquiry, InquirySchema };
