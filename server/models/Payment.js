const mongoose = require('mongoose');

// Money a member (or admin) has SENT to an admin and wants added to the fund.
const paymentSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toAdmin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    month: { type: String, required: true, index: true }, // "YYYY-MM"
    type: { type: String, enum: ['monthly', 'extra'], required: true },
    note: { type: String, default: '', trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    // Who created the record: the member themself ('member', needs an admin to confirm) or an admin
    // entering it on the member's behalf ('admin', confirmed straight away). Older records have no
    // value here and count as 'member'.
    source: { type: String, enum: ['member', 'admin'], default: 'member' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // the admin, when source is 'admin'
    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    editedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewNote: { type: String, default: '' },
  },
  { timestamps: true }
);

// Indexes for the queries the website actually runs (history filters, monthly report, approvals).
// Existing single-field indexes above stay; these are only added.
paymentSchema.index({ status: 1, month: -1, createdAt: -1 });
paymentSchema.index({ member: 1, status: 1, month: 1 });
paymentSchema.index({ toAdmin: 1, status: 1, createdAt: 1 });
paymentSchema.index({ source: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
