const mongoose = require('mongoose');

// Keep this list in step with src/app/components/product-panel/product-tags.ts
const PRODUCT_TAGS = ['tops', 'bottoms', 'jackets', 'dresses', 'shoes', 'accessories', 'casual', 'formal'];

// Images must be Cloudinary links. Change this if you ever host images elsewhere.
const IMAGE_URL = /^https:\/\/res\.cloudinary\.com\//;

const MAX_STOCK = 9999;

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
    // One size per product. The same design in another size is its own product.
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
    // How many pieces are left. Orders take from it, cancelled orders give back.
    stock: {
      type: Number,
      required: [true, 'Stock is required.'],
      min: [0, 'Stock cannot be below 0.'],
      max: [MAX_STOCK, `Stock can be up to ${MAX_STOCK}.`],
      validate: { validator: Number.isInteger, message: 'Stock must be a whole number.' },
      default: 1,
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
    isActive: { type: Boolean, default: true }, // admin hide / unhide
    removedAt: { type: Date, default: null }, // soft delete
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
module.exports.PRODUCT_TAGS = PRODUCT_TAGS;
module.exports.MAX_STOCK = MAX_STOCK;
