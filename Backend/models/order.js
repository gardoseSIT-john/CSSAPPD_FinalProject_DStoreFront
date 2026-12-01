const mongoose = require('mongoose');

const { FULFILMENT_TYPES, ORDER_STATUSES } = require('../lib/orderRules');

// How each kind of order is paid.
//   delivery: the buyer pays with the shop QR and sends a screenshot.
//   meetup:   the buyer pays cash when they meet the seller.
const PAYMENT_METHOD_FOR = { delivery: 'qr', meetup: 'cash' };
const PAYMENT_METHODS = ['qr', 'cash'];
const REFUND_STATUSES = ['none', 'due', 'done'];
const MAX_QUANTITY = 20; // per line

// Letters, digits, spaces, dashes, brackets and an optional leading +, with 7 to 15 digits in total.
const PHONE_CHARS = /^\+?[0-9\s\-()]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidPhone(value) {
  if (!PHONE_CHARS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

function isDelivery() {
  // `this` is the order for top-level paths, or the sub-document for nested ones.
  const doc = typeof this.ownerDocument === 'function' ? this.ownerDocument() : this;
  return doc.fulfilment === 'delivery';
}

function isMeetup() {
  const doc = typeof this.ownerDocument === 'function' ? this.ownerDocument() : this;
  return doc.fulfilment === 'meetup';
}

// A copy of the item as it was when the order was placed.
// Later edits, hiding or removing of the product never change an existing order.
const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    code: { type: String, required: true }, // line code, e.g. PIT-K7M2QX-1
    name: { type: String, required: true },
    size: { type: String, required: true },
    price: { type: Number, required: true, min: 0 }, // price of one piece
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_QUANTITY,
      validate: { validator: Number.isInteger, message: 'Quantity must be a whole number.' },
    },
    image: { type: String, required: true },
  },
  { _id: false }
);

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    by: { type: String, enum: ['buyer', 'admin', 'system'], required: true },
    note: { type: String, default: '', maxlength: 300 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true }, // PIT-K7M2QX

    fulfilment: {
      type: String,
      required: [true, 'Choose delivery or meet-up.'],
      enum: { values: FULFILMENT_TYPES, message: 'Choose delivery or meet-up.' },
    },

    items: {
      type: [itemSchema],
      validate: { validator: (list) => list.length >= 1, message: 'An order needs at least one item.' },
    },
    total: { type: Number, required: true, min: 0 },

    customer: {
      name: {
        type: String,
        required: [true, 'Name is required.'],
        trim: true,
        maxlength: [100, 'Name can be up to 100 characters.'],
      },
      contactNumber: {
        type: String,
        required: [true, 'Contact number is required.'],
        trim: true,
        validate: { validator: isValidPhone, message: 'Enter a valid contact number with 7 to 15 digits.' },
      },
      email: {
        type: String,
        trim: true,
        default: '',
        maxlength: [120, 'Email can be up to 120 characters.'],
        validate: { validator: (v) => !v || EMAIL.test(v), message: 'Enter a valid email address.' },
      },
    },

    // Filled for delivery orders only.
    delivery: {
      line1: {
        type: String,
        trim: true,
        default: '',
        required: [isDelivery, 'Street address is required.'],
        maxlength: [150, 'Street address can be up to 150 characters.'],
      },
      line2: { type: String, trim: true, default: '', maxlength: [150, 'Address line 2 can be up to 150 characters.'] },
      city: {
        type: String,
        trim: true,
        default: '',
        required: [isDelivery, 'City is required.'],
        maxlength: [80, 'City can be up to 80 characters.'],
      },
      region: { type: String, trim: true, default: '', maxlength: [80, 'Region can be up to 80 characters.'] },
      postalCode: {
        type: String,
        trim: true,
        default: '',
        required: [isDelivery, 'Postal code is required.'],
        maxlength: [12, 'Postal code can be up to 12 characters.'],
      },
      notes: { type: String, trim: true, default: '', maxlength: [300, 'Notes can be up to 300 characters.'] },
    },

    // Filled for meet-up orders only. The location comes from the admin's Settings list.
    meetup: {
      location: {
        type: String,
        trim: true,
        default: '',
        required: [isMeetup, 'Choose a meet-up location.'],
        maxlength: [100, 'Meet-up location can be up to 100 characters.'],
      },
      notes: { type: String, trim: true, default: '', maxlength: [300, 'Notes can be up to 300 characters.'] },
    },

    payment: {
      method: { type: String, enum: PAYMENT_METHODS, required: true },
      // The transaction number from the buyer's GCash/bank receipt. Optional.
      reference: { type: String, trim: true, default: '', maxlength: [60, 'Reference can be up to 60 characters.'] },
      proofUploadedAt: { type: Date, default: null },
      rejectedReason: { type: String, default: '' },
      // When the shop got the money (delivery: payment confirmed, meet-up: completed). Used by Finance.
      paidAt: { type: Date, default: null },
    },

    // Set when a paid order is cancelled: the shop owes the buyer their money back.
    refund: {
      status: { type: String, enum: REFUND_STATUSES, default: 'none' },
      amount: { type: Number, min: 0, default: 0 },
      reference: { type: String, trim: true, default: '', maxlength: 60 },
      note: { type: String, trim: true, default: '', maxlength: 300 },
      at: { type: Date, default: null },
    },

    acceptedTerms: {
      type: Boolean,
      required: [true, 'You must accept that all sales are final.'],
      validate: { validator: (v) => v === true, message: 'You must accept that all sales are final.' },
    },

    status: { type: String, enum: ORDER_STATUSES, required: true },
    statusChangedAt: { type: Date, default: Date.now },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

orderSchema.index({ 'payment.reference': 1 });
orderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.PAYMENT_METHOD_FOR = PAYMENT_METHOD_FOR;
module.exports.MAX_QUANTITY = MAX_QUANTITY;
module.exports.isValidPhone = isValidPhone;
