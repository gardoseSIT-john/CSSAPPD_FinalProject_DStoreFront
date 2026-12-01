// Backend/server.js
// Feature 1: MongoDB connection, CORS, health check.
// Feature 2: admin login.
// Feature 4: products API.
// Feature 8: placing orders.
require('dotenv').config({ quiet: true });

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:4200';

if (!MONGO_URI) {
  console.error('MONGO_URI is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Add a long random value to Backend/.env.');
  process.exit(1);
}

const app = express();

// On a host that puts a proxy in front of the app (Render, Railway, Heroku and similar),
// set TRUST_PROXY=1 so the rate limits see each visitor's own address.
// Leave it at 0 when running locally, or visitors could fake their address to dodge the limits.
const TRUST_PROXY = Number(process.env.TRUST_PROXY || 0);
if (!Number.isInteger(TRUST_PROXY) || TRUST_PROXY < 0) {
  console.error('TRUST_PROXY must be a whole number (0 locally, usually 1 on a hosting platform).');
  process.exit(1);
}
app.set('trust proxy', TRUST_PROXY);

// Only the Angular app's address may call this API from a browser.

// Only the Angular app's address may call this API from a browser.
app.use(cors({ origin: FRONTEND_ORIGIN }));
app.use(express.json());

// Health check. Handy for checking a deployment later.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

app.use('/api', authRoutes); // POST /api/login
app.use('/api', productRoutes); // products and admin product list
app.use('/api', orderRoutes); // POST /api/orders

async function start() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('Could not connect to MongoDB. Check MONGO_URI in Backend/.env.');
    console.error(err.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
  });
}

start();
