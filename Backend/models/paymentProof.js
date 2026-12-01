const mongoose = require('mongoose');

// A buyer's payment screenshot. Kept in the database, never on a public link:
// only a logged-in admin can open it (GET /api/admin/orders/:id/proof).
const paymentProofSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PaymentProof', paymentProofSchema);
