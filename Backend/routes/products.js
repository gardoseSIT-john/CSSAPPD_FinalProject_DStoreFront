const express = require('express');
const mongoose = require('mongoose');

const Product = require('../models/product');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

// What the public shop may see: for sale, not hidden, not removed.
const PUBLIC_FILTER = { status: 'available', isActive: true, removedAt: null };

// The only fields the admin form may send. status, isActive and removedAt have their own routes.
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

// GET /api/products/:id: one item. Reserved and sold items are still shown (with their status).
// Hidden, removed or unknown ids are a 404.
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

// GET /api/admin/products: everything, including hidden and removed
router.get('/admin/products', requireAdmin, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return serverError(res, err);
  }
});

// POST /api/products: add an item
router.post('/products', requireAdmin, async (req, res) => {
  try {
    const { name, description, size, price, images, tags } = req.body || {};
    const product = await Product.create({ name, description, size, price, images, tags });
    return res.status(201).json(product);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
    }
    return serverError(res, err);
  }
});

// PATCH /api/products/:id: edit an item (name, description, size, price, images, tags)
router.patch('/products/:id', requireAdmin, async (req, res) => {
  try {
    const product = await findNotRemoved(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    for (const field of EDITABLE_FIELDS) {
      if (req.body && req.body[field] !== undefined) {
        product[field] = req.body[field];
      }
    }

    await product.save(); // runs the schema validation
    return res.json(product);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please fix the following.', errors: validationMessages(err) });
    }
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

    // A reserved item belongs to an open order, so it can't be removed.
    if (product.status === 'reserved') {
      return res
        .status(409)
        .json({ message: "This item is part of an open order, so it can't be removed yet." });
    }

    product.removedAt = new Date();
    await product.save();
    return res.json({ message: 'Removed.' });
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
