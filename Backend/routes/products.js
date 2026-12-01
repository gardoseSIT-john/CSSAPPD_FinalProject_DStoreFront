const express = require('express');
const mongoose = require('mongoose');

const Product = require('../models/product');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

// What the public shop may see: not hidden, not removed. Sold-out items (stock 0) are shown with a badge.
const PUBLIC_FILTER = { isActive: true, removedAt: null };

// The only fields the admin form may send. isActive and removedAt have their own routes.
// stock is handled separately so a sale that happens while the form is open is never overwritten.
const EDITABLE_FIELDS = ['name', 'description', 'size', 'price', 'images', 'tags'];

function serverError(res, err) {
  console.error('Products error:', err.message);
  return res.status(500).json({ message: 'Something went wrong. Try again.' });
}

// Turns a Mongoose validation failure into a plain list of messages.
function validationMessages(err) {
  return Object.values(err.errors).map((e) =>
    e.name === 'CastError' ? `${e.path} has the wrong type.` : e.message
  );
}

// Finds a product that has not been removed. Returns null for a bad or unknown id.
async function findNotRemoved(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Product.findOne({ _id: id, removedAt: null });
}

// ---------- Public ----------

// GET /api/products: items for sale
router.get('/products', async (req, res) => {
  try {
    const products = await Product.find(PUBLIC_FILTER).sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/products/:id: one item, sold out or not. Hidden, removed or unknown ids are a 404.
router.get('/products/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const product = await Product.findOne({ _id: req.params.id, isActive: true, removedAt: null });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json(product);
  } catch (err) {
    return serverError(res, err);
  }
});

// ---------- Admin ----------

// GET /api/admin/products: everything that isn't removed, including hidden and sold-out items
router.get('/admin/products', requireAdmin, async (req, res) => {
  try {
    const products = await Product.find({ removedAt: null }).sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return serverError(res, err);
  }
});

// POST /api/products: add an item
router.post('/products', requireAdmin, async (req, res) => {
  try {
    const { name, description, size, price, images, tags, stock } = req.body || {};
    const product = await Product.create({ name, description, size, price, images, tags, stock });
    return res.status(201).json(product);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
    }
    return serverError(res, err);
  }
});

// PATCH /api/products/:id: edit an item (name, description, size, price, images, tags, and stock)
// To change stock, send { "stock": 7, "expectedStock": 5 } where expectedStock is the number the form showed.
router.patch('/products/:id', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const product = await findNotRemoved(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Check the edited product as a whole first.
    const changes = {};
    for (const field of EDITABLE_FIELDS) {
      if (body[field] !== undefined) product[field] = body[field];
    }
    await product.validate();
    for (const field of EDITABLE_FIELDS) {
      if (body[field] !== undefined) changes[field] = product[field];
    }

    // Then save it in one step. With a stock change, the save only happens while the stock
    // is still what the admin saw, so a sale made meanwhile is never overwritten.
    const filter = { _id: product._id, removedAt: null };
    if (body.stock !== undefined) {
      const problem = stockProblem(body.stock, body.expectedStock);
      if (problem) return res.status(400).json({ message: 'Please fix the following.', errors: [problem] });
      changes.stock = body.stock;
      filter.stock = body.expectedStock;
    }

    const updated = await Product.findOneAndUpdate(filter, { $set: changes }, { new: true });
    if (!updated) return stockChanged(res, product._id);
    return res.json(updated);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
    }
    return serverError(res, err);
  }
});

/** Returns a message when the stock numbers sent are not usable, or null when they are fine. */
function stockProblem(stock, expected) {
  if (!Number.isInteger(stock) || stock < 0 || stock > Product.MAX_STOCK) {
    return `Stock must be a whole number from 0 to ${Product.MAX_STOCK}.`;
  }
  if (!Number.isInteger(expected)) return 'expectedStock (the stock you saw) is required.';
  return null;
}

/** The 404 or 409 answer when a stock update matched nothing. */
async function stockChanged(res, id) {
  const current = await Product.findOne({ _id: id, removedAt: null }).select('stock');
  if (!current) return res.status(404).json({ message: 'Product not found.' });
  return res.status(409).json({
    message: `The stock changed to ${current.stock} while you were editing (an order came in or was cancelled). Nothing was saved. Check it and try again.`,
    stock: current.stock,
  });
}

// PATCH /api/products/:id/stock  with { "stock": 7, "expectedStock": 5 }: the quick stock edit in the table
router.patch('/products/:id/stock', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const { stock, expectedStock } = req.body || {};
    const problem = stockProblem(stock, expectedStock);
    if (problem) return res.status(400).json({ message: 'Please fix the following.', errors: [problem] });

    const updated = await Product.findOneAndUpdate(
      { _id: req.params.id, removedAt: null, stock: expectedStock },
      { $set: { stock } },
      { new: true }
    );
    if (!updated) return stockChanged(res, req.params.id);
    return res.json(updated);
  } catch (err) {
    return serverError(res, err);
  }
});

// PATCH /api/products/:id/visibility: hide ({ "isActive": false }) or unhide ({ "isActive": true })
router.patch('/products/:id/visibility', requireAdmin, async (req, res) => {
  try {
    const isActive = req.body && req.body.isActive;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive must be true or false.' });
    }

    const product = await findNotRemoved(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    product.isActive = isActive;
    await product.save();
    return res.json(product);
  } catch (err) {
    return serverError(res, err);
  }
});

// DELETE /api/products/:id: remove an item (soft delete: sets removedAt, keeps the record)
router.delete('/products/:id', requireAdmin, async (req, res) => {
  try {
    const product = await findNotRemoved(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Orders keep their own copy of each item, so removing a product never changes an order.
    product.removedAt = new Date();
    await product.save();
    return res.json({ message: 'Removed.' });
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
