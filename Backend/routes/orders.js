const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');

const Order = require('../models/order');
const Product = require('../models/product');

const router = express.Router();

const MAX_ITEMS = 20;

// Slows down order spam: 20 orders per 15 minutes from one address.
// The counter lives in memory, so restarting the server resets it.
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many orders from this device. Try again later.' },
});

// Fields checked before any item is reserved.
const CUSTOMER_PATHS = [
  'customer.name',
  'customer.contactNumber',
  'customer.email',
  'delivery.line1',
  'delivery.line2',
  'delivery.city',
  'delivery.region',
  'delivery.postalCode',
  'delivery.notes',
  'payment.method',
  'payment.reference',
  'acceptedTerms',
];

// Reference like DS-K7M2QX. Letters and digits that are easy to read out are used (no 0, O, 1, I).
const REFERENCE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newReference() {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (const byte of bytes) {
    code += REFERENCE_CHARS[byte % REFERENCE_CHARS.length];
  }
  return `DS-${code}`;
}

function validationMessages(err) {
  return Object.values(err.errors).map((e) =>
    e.name === 'CastError' ? `${e.path} has the wrong type.` : e.message
  );
}

// Puts items back on sale after a failed order.
async function release(products) {
  if (products.length === 0) return;
  await Product.updateMany(
    { _id: { $in: products.map((p) => p._id) }, status: 'reserved' },
    { $set: { status: 'available' } }
  );
}

// POST /api/orders (public): place an order
router.post('/orders', orderLimiter, async (req, res) => {
  const body = req.body || {};
  const reserved = [];

  try {
    // 1. The list of items
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_ITEMS) {
      return res
        .status(400)
        .json({ message: 'Please fix the following.', errors: [`Add between 1 and ${MAX_ITEMS} items.`] });
    }
    const ids = [...new Set(body.items.map(String))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: 'Please fix the following.', errors: ['One or more items are invalid.'] });
    }
    ids.sort(); // everyone reserves in the same order, so two orders can't block each other

    // 2. The customer's details, checked before anything is reserved
    const customer = body.customer || {};
    const delivery = body.delivery || {};
    const draft = new Order({
      customer: { name: customer.name, contactNumber: customer.contactNumber, email: customer.email },
      delivery: {
        line1: delivery.line1,
        line2: delivery.line2,
        city: delivery.city,
        region: delivery.region,
        postalCode: delivery.postalCode,
        notes: delivery.notes,
      },
      payment: { method: body.paymentMethod, reference: body.paymentReference },
      acceptedTerms: body.acceptedTerms,
    });

    try {
      await draft.validate(CUSTOMER_PATHS);
    } catch (err) {
      if (err.name === 'ValidationError') {
        return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
      }
      throw err;
    }

    // 3. Reserve each item. The update only succeeds if the item is still for sale,
    //    so when two customers order the same item at once, only one of them gets it.
    const failedIds = [];
    for (const id of ids) {
      const product = await Product.findOneAndUpdate(
        { _id: id, status: 'available', isActive: true, removedAt: null },
        { $set: { status: 'reserved' } },
        { new: true }
      );
      if (product) {
        reserved.push(product);
      } else {
        failedIds.push(id);
      }
    }

    if (failedIds.length > 0) {
      await release(reserved);
      const found = await Product.find({ _id: { $in: failedIds } }).select('name');
      const nameById = new Map(found.map((p) => [p._id.toString(), p.name]));
      return res.status(409).json({
        message: 'Some items are no longer available.',
        unavailable: failedIds.map((id) => ({ id, name: nameById.get(id) || null })),
      });
    }

    // 4. Save the order with a copy of each item as it is right now
    draft.items = reserved.map((p) => ({
      product: p._id,
      name: p.name,
      size: p.size,
      price: p.price,
      image: p.images[0],
    }));
    draft.total = Math.round(draft.items.reduce((sum, item) => sum + item.price, 0) * 100) / 100;

    for (let attempt = 0; attempt < 3; attempt++) {
      draft.reference = newReference();
      try {
        await draft.save();
        return res.status(201).json({ reference: draft.reference, total: draft.total, status: draft.status });
      } catch (err) {
        // 11000 = the random reference already exists. Try another one.
        if (err.code === 11000 && attempt < 2) continue;
        throw err;
      }
    }
  } catch (err) {
    // Something failed after items were reserved: put them back on sale.
    try {
      await release(reserved);
    } catch (releaseErr) {
      console.error('Could not release reserved items:', releaseErr.message);
    }

    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
    }
    console.error('Orders error:', err.message);
    return res.status(500).json({ message: 'Something went wrong. Try again.' });
  }
});

module.exports = router;
