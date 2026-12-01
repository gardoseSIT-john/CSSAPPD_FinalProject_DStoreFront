const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const rateLimit = require('express-rate-limit');

const Order = require('../models/order');
const PaymentProof = require('../models/paymentProof');
const Product = require('../models/product');
const Settings = require('../models/settings');
const requireAdmin = require('../middleware/requireAdmin');
const { takeStock, giveBack } = require('../lib/stock');
const {
  FIRST_STATUS,
  FULFILMENT_TYPES,
  STATUS_LABELS,
  canAdminMove,
  paymentArrivesWith,
  staleReason,
} = require('../lib/orderRules');

const router = express.Router();

const MAX_LINES = 20;
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

// ---------- rate limits (counters live in memory; a restart resets them) ----------
const limiter = (limit, message) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { message } });

const orderLimiter = limiter(20, 'Too many orders from this device. Try again later.');
const trackLimiter = limiter(40, 'Too many lookups from this device. Try again in 15 minutes.');
const proofLimiter = limiter(10, 'Too many uploads from this device. Try again in 15 minutes.');

// ---------- helpers ----------

// Reference like PIT-K7M2QX. Letters and digits that are easy to read out (no 0, O, 1, I).
const REFERENCE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newReference() {
  let code = '';
  for (const byte of crypto.randomBytes(6)) code += REFERENCE_CHARS[byte % REFERENCE_CHARS.length];
  return `PIT-${code}`;
}

const digitsOf = (value) => String(value || '').replace(/\D/g, '');
const cleanReference = (value) => String(value || '').trim().toUpperCase();
const round2 = (n) => Math.round(n * 100) / 100;

function validationMessages(err) {
  return Object.values(err.errors).map((e) =>
    e.name === 'CastError' ? `${e.path} has the wrong type.` : e.message
  );
}

const badRequest = (res, errors) => res.status(400).json({ message: 'Please fix the following.', errors });

function serverError(res, err) {
  console.error('Orders error:', err.message);
  return res.status(500).json({ message: 'Something went wrong. Try again.' });
}

/** Finds an order by its reference, only if the contact number matches (the buyer's "password"). */
async function findBuyersOrder(reference, contactNumber) {
  const ref = cleanReference(reference);
  if (!/^PIT-[A-Z0-9]{6}$/.test(ref) || digitsOf(contactNumber).length < 7) return null;
  const order = await Order.findOne({ reference: ref });
  if (!order || digitsOf(order.customer.contactNumber) !== digitsOf(contactNumber)) return null;
  return order;
}

/** What the buyer may see about their own order. No admin-only details. */
function buyerView(order) {
  return {
    reference: order.reference,
    fulfilment: order.fulfilment,
    status: order.status,
    statusLabel: STATUS_LABELS[order.status],
    createdAt: order.createdAt,
    items: order.items.map(({ code, name, size, price, quantity, image }) => ({ code, name, size, price, quantity, image })),
    total: order.total,
    customer: { name: order.customer.name },
    delivery: order.fulfilment === 'delivery' ? { city: order.delivery.city } : null,
    meetup: order.fulfilment === 'meetup' ? { location: order.meetup.location } : null,
    payment: {
      method: order.payment.method,
      reference: order.payment.reference,
      proofSent: Boolean(order.payment.proofUploadedAt),
      rejectedReason: order.status === 'awaiting_payment' ? order.payment.rejectedReason : '',
      paid: Boolean(order.payment.paidAt),
    },
    refund: { status: order.refund.status, amount: order.refund.amount },
    history: order.history.map(({ status, at, note }) => ({ status, label: STATUS_LABELS[status], at, note })),
  };
}

/** Reads the file type from its first bytes, so a renamed file can't pretend to be an image. */
function imageTypeOf(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
    return 'image/webp';
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROOF_BYTES, files: 1, fields: 5 },
});

/** Runs multer and turns its errors into clear 400 answers. */
function receiveProof(req, res, next) {
  upload.single('proof')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return badRequest(res, ['The screenshot must be 5 MB or smaller.']);
    return badRequest(res, ['Send one screenshot (JPG, PNG or WebP).']);
  });
}

// ====================================================================================
// Public (buyers)
// ====================================================================================

// POST /api/orders: place an order
// { items: [{ id, quantity }], fulfilment: 'delivery' | 'meetup', customer: {...},
//   delivery: {...} or meetup: { location, notes }, acceptedTerms: true }
router.post('/orders', orderLimiter, async (req, res) => {
  const body = req.body || {};
  let taken = [];

  try {
    // 1. The lines: merge repeated ids, check quantities.
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_LINES) {
      return badRequest(res, [`Add between 1 and ${MAX_LINES} items.`]);
    }
    const quantities = new Map();
    for (const raw of body.items) {
      const id = String(raw && raw.id);
      const quantity = raw && raw.quantity;
      if (!mongoose.isValidObjectId(id)) return badRequest(res, ['One or more items are invalid.']);
      if (!Number.isInteger(quantity) || quantity < 1) return badRequest(res, ['Each quantity must be a whole number of 1 or more.']);
      quantities.set(id, (quantities.get(id) || 0) + quantity);
    }
    const lines = [...quantities].map(([id, quantity]) => ({ id, quantity }));
    if (lines.some((l) => l.quantity > Order.MAX_QUANTITY)) {
      return badRequest(res, [`You can order up to ${Order.MAX_QUANTITY} of one item.`]);
    }

    // 2. The buyer's details, checked before any stock is taken.
    const fulfilment = body.fulfilment;
    if (!FULFILMENT_TYPES.includes(fulfilment)) return badRequest(res, ['Choose delivery or meet-up.']);

    const customer = body.customer || {};
    const delivery = body.delivery || {};
    const meetup = body.meetup || {};
    const draft = new Order({
      fulfilment,
      customer: { name: customer.name, contactNumber: customer.contactNumber, email: customer.email },
      delivery:
        fulfilment === 'delivery'
          ? {
              line1: delivery.line1,
              line2: delivery.line2,
              city: delivery.city,
              region: delivery.region,
              postalCode: delivery.postalCode,
              notes: delivery.notes,
            }
          : {},
      meetup: fulfilment === 'meetup' ? { location: meetup.location, notes: meetup.notes } : {},
      payment: { method: Order.PAYMENT_METHOD_FOR[fulfilment] },
      acceptedTerms: body.acceptedTerms,
      status: FIRST_STATUS[fulfilment],
    });

    try {
      await draft.validate([
        'fulfilment',
        'customer.name',
        'customer.contactNumber',
        'customer.email',
        'delivery.line1',
        'delivery.line2',
        'delivery.city',
        'delivery.region',
        'delivery.postalCode',
        'delivery.notes',
        'meetup.location',
        'meetup.notes',
        'acceptedTerms',
      ]);
    } catch (err) {
      if (err.name === 'ValidationError') return badRequest(res, validationMessages(err));
      throw err;
    }

    if (fulfilment === 'meetup') {
      const settings = await Settings.current();
      if (!settings.meetupLocations.includes(draft.meetup.location)) {
        return badRequest(res, ['Choose one of the meet-up locations in the list.']);
      }
    }

    // 3. Take the stock: "take N only if N are left".
    const result = await takeStock(lines);
    if (result.failed.length > 0) {
      const ids = result.failed.map((l) => l.id);
      const found = await Product.find({ _id: { $in: ids } }).select('name stock isActive removedAt');
      const byId = new Map(found.map((p) => [p._id.toString(), p]));
      return res.status(409).json({
        message: 'Some items are no longer available in that quantity.',
        unavailable: result.failed.map((l) => {
          const p = byId.get(l.id);
          const forSale = p && p.isActive && !p.removedAt;
          return { id: l.id, name: p ? p.name : null, wanted: l.quantity, available: forSale ? p.stock : 0 };
        }),
      });
    }
    taken = result.taken;

    // 4. Save the order with a copy of each item as it is right now.
    const now = new Date();
    draft.statusChangedAt = now;
    draft.history = [{ status: draft.status, at: now, by: 'buyer', note: 'Order placed.' }];
    draft.total = round2(taken.reduce((sum, t) => sum + t.product.price * t.quantity, 0));

    for (let attempt = 0; attempt < 3; attempt++) {
      draft.reference = newReference();
      draft.items = taken.map((t, index) => ({
        product: t.product._id,
        code: `${draft.reference}-${index + 1}`,
        name: t.product.name,
        size: t.product.size,
        price: t.product.price,
        quantity: t.quantity,
        image: t.product.images[0],
      }));
      try {
        await draft.save();
        return res.status(201).json({
          reference: draft.reference,
          total: draft.total,
          status: draft.status,
          fulfilment: draft.fulfilment,
        });
      } catch (err) {
        // 11000 = the random reference already exists. Try another one.
        if (err.code === 11000 && attempt < 2) continue;
        throw err;
      }
    }
  } catch (err) {
    // Something failed after the stock was taken: give it back.
    try {
      await giveBack(taken.map((t) => ({ product: t.product._id, quantity: t.quantity })));
    } catch (giveBackErr) {
      console.error('Could not give stock back:', giveBackErr.message);
    }
    if (err.name === 'ValidationError') return badRequest(res, validationMessages(err));
    return serverError(res, err);
  }
});

// POST /api/orders/track  with { reference, contactNumber }: the buyer's Track Order page
router.post('/orders/track', trackLimiter, async (req, res) => {
  try {
    const { reference, contactNumber } = req.body || {};
    const order = await findBuyersOrder(reference, contactNumber);
    if (!order) {
      return res.status(404).json({ message: 'No order matches that reference and contact number.' });
    }
    return res.json(buyerView(order));
  } catch (err) {
    return serverError(res, err);
  }
});

// POST /api/orders/payment-proof  (multipart form): reference, contactNumber, paymentReference (optional), proof (file)
// The buyer sends the screenshot of their QR payment. It is checked, then kept privately for the admin.
router.post('/orders/payment-proof', proofLimiter, receiveProof, async (req, res) => {
  try {
    const body = req.body || {};
    const order = await findBuyersOrder(body.reference, body.contactNumber);
    if (!order) {
      return res.status(404).json({ message: 'No order matches that reference and contact number.' });
    }
    if (order.fulfilment !== 'delivery') {
      return res.status(409).json({ message: 'Meet-up orders are paid in cash when you meet.' });
    }
    if (!['awaiting_payment', 'payment_review'].includes(order.status)) {
      return res.status(409).json({ message: `This order is ${STATUS_LABELS[order.status].toLowerCase()}, so a payment can't be sent now.` });
    }

    if (!req.file) return badRequest(res, ['Attach the screenshot of your payment.']);
    const contentType = imageTypeOf(req.file.buffer);
    if (!contentType) return badRequest(res, ['The screenshot must be a JPG, PNG or WebP image.']);

    const paymentReference = String(body.paymentReference || '').trim();
    if (paymentReference.length > 60) return badRequest(res, ['The reference number can be up to 60 characters.']);

    // Only one screenshot per order: a new one replaces the old one.
    const fromStatus = order.status;
    const now = new Date();
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, status: fromStatus },
      {
        $set: {
          status: 'payment_review',
          statusChangedAt: fromStatus === 'payment_review' ? order.statusChangedAt : now,
          'payment.reference': paymentReference,
          'payment.proofUploadedAt': now,
          'payment.rejectedReason': '',
        },
        $push: {
          history: {
            status: 'payment_review',
            at: now,
            by: 'buyer',
            note: fromStatus === 'payment_review' ? 'New payment screenshot sent.' : 'Payment screenshot sent.',
          },
        },
      },
      { new: true }
    );
    if (!updated) return res.status(409).json({ message: 'The order changed while you were sending. Refresh and try again.' });

    await PaymentProof.deleteMany({ order: order._id });
    await PaymentProof.create({ order: order._id, contentType, size: req.file.size, data: req.file.buffer });

    return res.status(201).json(buyerView(updated));
  } catch (err) {
    return serverError(res, err);
  }
});

// ====================================================================================
// Admin
// ====================================================================================

/** An order as the admin sees it, plus the "stale" flag and payment references used by other orders. */
function adminView(order, duplicates, now) {
  const plain = order.toObject ? order.toObject() : order;
  return {
    ...plain,
    statusLabel: STATUS_LABELS[plain.status],
    stale: staleReason(plain, now),
    duplicateReferenceOf: duplicates || [],
  };
}

/** For each payment reference used by more than one order, the other orders' references. */
async function duplicateMap(orders) {
  const refs = [...new Set(orders.map((o) => o.payment.reference.trim().toUpperCase()).filter(Boolean))];
  if (refs.length === 0) return new Map();
  const groups = await Order.aggregate([
    { $match: { 'payment.reference': { $ne: '' } } },
    { $group: { _id: { $toUpper: { $trim: { input: '$payment.reference' } } }, orders: { $push: '$reference' } } },
    { $match: { _id: { $in: refs }, 'orders.1': { $exists: true } } },
  ]);
  const map = new Map();
  for (const group of groups) {
    for (const reference of group.orders) {
      map.set(reference, group.orders.filter((r) => r !== reference));
    }
  }
  return map;
}

// GET /api/admin/orders: every order, newest first.
router.get('/admin/orders', requireAdmin, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(1000);
    const duplicates = await duplicateMap(orders);
    const now = new Date();
    return res.json(orders.map((o) => adminView(o, duplicates.get(o.reference), now)));
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/admin/orders/:id/proof: the buyer's payment screenshot (admin only, never cached)
router.get('/admin/orders/:id/proof', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'No screenshot.' });
    const proof = await PaymentProof.findOne({ order: req.params.id }).sort({ createdAt: -1 });
    if (!proof) return res.status(404).json({ message: 'No screenshot for this order.' });
    res.set('Content-Type', proof.contentType);
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    return res.send(proof.data);
  } catch (err) {
    return serverError(res, err);
  }
});

// PATCH /api/admin/orders/:id/status  with { "status": "...", "note": "optional, required to reject a payment" }
router.patch('/admin/orders/:id/status', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const next = req.body && req.body.status;
    const note = String((req.body && req.body.note) || '').trim().slice(0, 300);

    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Order not found.' });
    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    if (typeof next !== 'string' || !canAdminMove(order.fulfilment, order.status, next)) {
      return res.status(409).json({
        message: `This order is ${STATUS_LABELS[order.status].toLowerCase()}, so it can't be moved to "${STATUS_LABELS[next] || next}".`,
      });
    }

    const rejecting = order.status === 'payment_review' && next === 'awaiting_payment';
    if (rejecting && !note) {
      return badRequest(res, ['Say why the payment was not accepted. The buyer sees this note.']);
    }

    const now = new Date();
    const set = { status: next, statusChangedAt: now };
    if (paymentArrivesWith(order.fulfilment, order.status, next)) set['payment.paidAt'] = now;
    if (rejecting) set['payment.rejectedReason'] = note;

    // Cancelling an order the shop already has money for means the money must go back.
    const alreadyPaid = Boolean(order.payment.paidAt);
    if (next === 'cancelled' && alreadyPaid) {
      set['refund.status'] = 'due';
      set['refund.amount'] = order.total;
    }

    // Only applies if nobody changed the order since it was read (two tabs, double clicks).
    const updated = await Order.findOneAndUpdate(
      { _id: id, status: order.status },
      { $set: set, $push: { history: { status: next, at: now, by: 'admin', note } } },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: 'Someone else changed this order just now. The list has been refreshed.' });
    }

    if (next === 'cancelled') {
      try {
        await giveBack(updated.items.map((i) => ({ product: i.product, quantity: i.quantity })));
      } catch (err) {
        // Undo, so the order and the stock don't disagree.
        await Order.updateOne(
          { _id: id },
          {
            $set: { status: order.status, statusChangedAt: order.statusChangedAt, refund: order.refund },
            $pop: { history: 1 },
          }
        );
        throw err;
      }
    }

    const duplicates = await duplicateMap([updated]);
    return res.json(adminView(updated, duplicates.get(updated.reference), now));
  } catch (err) {
    return serverError(res, err);
  }
});

// PATCH /api/admin/orders/:id/refund  with { amount, reference, note }: record that the money was sent back
router.patch('/admin/orders/:id/refund', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Order not found.' });
    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (order.refund.status !== 'due') {
      return res.status(409).json({ message: 'This order has no refund waiting to be recorded.' });
    }

    const body = req.body || {};
    const amount = Number(body.amount);
    const errors = [];
    if (!Number.isFinite(amount) || amount <= 0 || amount > order.total) {
      errors.push(`The refund must be more than 0 and at most the order total (${order.total}).`);
    }
    const reference = String(body.reference || '').trim();
    const note = String(body.note || '').trim();
    if (reference.length > 60) errors.push('The refund reference can be up to 60 characters.');
    if (note.length > 300) errors.push('The note can be up to 300 characters.');
    if (errors.length > 0) return badRequest(res, errors);

    const now = new Date();
    const updated = await Order.findOneAndUpdate(
      { _id: id, 'refund.status': 'due' },
      {
        $set: {
          'refund.status': 'done',
          'refund.amount': round2(amount),
          'refund.reference': reference,
          'refund.note': note,
          'refund.at': now,
        },
        $push: {
          history: { status: order.status, at: now, by: 'admin', note: `Refund of ${round2(amount)} sent.${note ? ' ' + note : ''}`.slice(0, 300) },
        },
      },
      { new: true }
    );
    if (!updated) return res.status(409).json({ message: 'This refund was already recorded.' });

    const duplicates = await duplicateMap([updated]);
    return res.json(adminView(updated, duplicates.get(updated.reference), now));
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
module.exports.imageTypeOf = imageTypeOf;
