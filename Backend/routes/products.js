const express = require('express');
const mongoose = require('mongoose');

const Product = require('../models/product');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

// What the public shop may see: for sale, not hidden, not removed.
const PUBLIC_FILTER = { status: 'available', isActive: true, removedAt: null };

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

// GET /api/products  (public): items for sale
router.get('/products', async (req, res) => {
  try {
    const products = await Product.find(PUBLIC_FILTER).sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/products/:id  (public): one item. Reserved and sold items are still shown
// (with their status). Hidden, removed or unknown ids are a 404.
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

// GET /api/admin/products  (admin): everything, including hidden and removed
router.get('/admin/products', requireAdmin, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return serverError(res, err);
  }
});

// POST /api/products  (admin): add an item
router.post('/products', requireAdmin, async (req, res) => {
  try {
    // Only these fields are accepted. status, isActive and removedAt always start at their defaults.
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

module.exports = router;
