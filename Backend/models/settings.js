const mongoose = require('mongoose');

// One document holds the shop settings the admin edits on the Settings page.
// Everything here is shown to buyers, so never put secrets in it.
const IMAGE_URL = /^https:\/\/res\.cloudinary\.com\//;

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'shop', unique: true },

    // Places a buyer can pick for a meet-up order. Empty = meet-up is switched off.
    meetupLocations: {
      type: [{ type: String, trim: true, maxlength: [100, 'A meet-up location can be up to 100 characters.'] }],
      default: [],
      validate: { validator: (list) => list.length <= 20, message: 'Add up to 20 meet-up locations.' },
    },

    // How delivery orders are paid: the shop's QR code and account details.
    payment: {
      channel: { type: String, trim: true, default: 'GCash', maxlength: [40, 'Channel can be up to 40 characters.'] },
      accountName: { type: String, trim: true, default: '', maxlength: [80, 'Account name can be up to 80 characters.'] },
      accountNumber: {
        type: String,
        trim: true,
        default: '',
        maxlength: [40, 'Account number can be up to 40 characters.'],
      },
      qrImage: {
        type: String,
        default: '',
        validate: { validator: (v) => !v || IMAGE_URL.test(v), message: 'Upload the QR image through the shop.' },
      },
      instructions: {
        type: String,
        trim: true,
        default: '',
        maxlength: [300, 'Instructions can be up to 300 characters.'],
      },
    },
  },
  { timestamps: true }
);

/** Reads the shop settings, creating the default ones the first time. */
settingsSchema.statics.current = async function current() {
  return this.findOneAndUpdate({ key: 'shop' }, { $setOnInsert: { key: 'shop' } }, { upsert: true, new: true });
};

module.exports = mongoose.model('Settings', settingsSchema);
