const express = require('express');

const Order = require('../models/order');
const Product = require('../models/product');
const requireAdmin = require('../middleware/requireAdmin');
const { computeStats } = require('../lib/finance');

const router = express.Router();

// GET /api/admin/stats: every number on the Dashboard and Finance pages (see FINANCE.md)
router.get('/admin/stats', requireAdmin, async (req, res) => {
  try {
    const [orders, products] = await Promise.all([Order.find().lean(), Product.find().lean()]);
    const timeZone = process.env.SHOP_TIMEZONE || 'Asia/Manila';
    return res.json(computeStats(orders, products, { now: new Date(), timeZone }));
  } catch (err) {
    console.error('Stats error:', err.message);
    return res.status(500).json({ message: 'Something went wrong. Try again.' });
  }
});

module.exports = router;
