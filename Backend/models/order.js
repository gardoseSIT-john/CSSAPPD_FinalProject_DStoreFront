const mongoose = require('mongoose');

// Payment methods the shop accepts. Keep in step with src/app/components/checkout/payment-methods.ts.
// requiresReference: true means the customer must type a payment reference (transfers, e-wallets).
const PAYMENT_METHODS = {
  cash_on_delivery: { label: 'Cash on delivery', requiresReference: false },
};

const ORDER_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

// Letters, digits, spaces, dashes, brackets and an optional leading +, with 7 to 15 digits in total.
const PHONE_CHARS = /^\+?[0-9\s\-()]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidPhone(value) {
  if (!PHONE_CHARS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

// A copy of the item as it was when the order was placed.
// Later edits, hiding or removing of the product never change an existing order.
const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    size: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },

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

    delivery: {
      line1: {
        type: String,
        required: [true, 'Street address is required.'],
        trim: true,
        maxlength: [150, 'Street address can be up to 150 characters.'],
      },
      line2: { type: String, trim: true, default: '', maxlength: [150, 'Address line 2 can be up to 150 characters.'] },
      city: {
        type: String,
        required: [true, 'City is required.'],
        trim: true,
        maxlength: [80, 'City can be up to 80 characters.'],
      },
      region: { type: String, trim: true, default: '', maxlength: [80, 'Region can be up to 80 characters.'] },
      postalCode: {
        type: String,
        required: [true, 'Postal code is required.'],
        trim: true,
        maxlength: [12, 'Postal code can be up to 12 characters.'],
      },
      notes: { type: String, trim: true, default: '', maxlength: [300, 'Notes can be up to 300 characters.'] },
    },

    payment: {
      method: {
        type: String,
        required: [true, 'Choose a payment method.'],
        enum: { values: Object.keys(PAYMENT_METHODS), message: 'Choose a valid payment method.' },
      },
      reference: {
        type: String,
        trim: true,
        default: '',
        maxlength: [60, 'Payment reference can be up to 60 characters.'],
        required: [
          function () {
            const method = PAYMENT_METHODS[this.payment && this.payment.method];
            return Boolean(method && method.requiresReference);
          },
          'Enter the payment reference.',
        ],
      },
    },

    acceptedTerms: {
      type: Boolean,
      required: [true, 'You must accept that all sales are final.'],
      validate: { validator: (v) => v === true, message: 'You must accept that all sales are final.' },
    },

    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
module.exports.ORDER_STATUSES = ORDER_STATUSES;
