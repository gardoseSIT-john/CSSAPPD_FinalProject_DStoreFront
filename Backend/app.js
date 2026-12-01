// Builds the API. server.js starts it; the tests use it directly.
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const settingsRoutes = require('./routes/settings');
const statsRoutes = require('./routes/stats');

function createApp({ frontendOrigin = 'http://localhost:4200', trustProxy = 0 } = {}) {
  const app = express();

  // On a host that puts a proxy in front of the app (Render, Railway, Heroku and similar),
  // TRUST_PROXY=1 lets the rate limits see each visitor's own address.
  app.set('trust proxy', trustProxy);

  // Only the Angular app's address may call this API from a browser.
  app.use(cors({ origin: frontendOrigin }));
  app.use(express.json({ limit: '100kb' }));

  // Health check. Handy for checking a deployment.
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    });
  });

  app.use('/api', authRoutes); // POST /api/login
  app.use('/api', productRoutes); // products and the admin product list
  app.use('/api', orderRoutes); // orders, tracking, payment screenshots, admin order steps
  app.use('/api', settingsRoutes); // meet-up locations and the shop QR
  app.use('/api', statsRoutes); // dashboard and finance numbers

  // Unknown API address
  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found.' }));

  // Broken JSON in a request body
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request body is not valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ message: 'The request is too large.' });
    console.error('Unexpected error:', err.message);
    return res.status(500).json({ message: 'Something went wrong. Try again.' });
  });

  return app;
}

module.exports = { createApp };
