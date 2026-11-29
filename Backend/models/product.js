const mongoose = require('mongoose');

// Keep this list in step with src/app/components/product-panel/product-tags.ts
const PRODUCT_TAGS = ['tops', 'bottoms', 'jackets', 'dresses', 'shoes', 'accessories', 'casual', 'formal'];

// Sale status of a one-of-a-kind item. Hiding and removing are separate (isActive, removedAt).
const PRODUCT_STATUSES = ['available', 'reserved', 'sold'];

// Images must be Cloudinary links. Change this if you ever host images elsewhere.
const IMAGE_URL = /^https:\/\/res\.cloudinary\.com\//;

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      maxlength: [100, 'Name can be up to 100 characters.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Description can be up to 1000 characters.'],
    },
    size: {
      type: String,
      required: [true, 'Size is required.'],
      trim: true,
      maxlength: [30, 'Size can be up to 30 characters.'],
    },
    price: {
      type: Number,
      required: [true, 'Price is required.'],
      min: [0.01, 'Price must be above 0.'],
    },
    images: {
      type: [String],
      validate: {
        validator: (list) =>
          Array.isArray(list) && list.length >= 1 && list.length <= 5 && list.every((u) => IMAGE_URL.test(u)),
        message: 'Add between 1 and 5 images, uploaded through the shop.',
      },
    },
    tags: {
      type: [{ type: String, enum: { values: PRODUCT_TAGS, message: '"{VALUE}" is not an allowed tag.' } }],
      default: [],
    },
    status: { type: String, enum: PRODUCT_STATUSES, default: 'available' },
    isActive: { type: Boolean, default: true }, // admin hide / unhide
    removedAt: { type: Date, default: null }, // soft delete
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
module.exports.PRODUCT_TAGS = PRODUCT_TAGS;
module.exports.PRODUCT_STATUSES = PRODUCT_STATUSES;
