// Backend/server.js: checks the settings in .env, connects to MongoDB and starts the API.
// The routes themselves are set up in app.js.
require('dotenv').config({ quiet: true });

const mongoose = require('mongoose');
const { createApp } = require('./app');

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

// 0 when running locally. 1 on a host that sits behind a proxy (Render, Railway, Heroku...).
// Leave it at 0 locally, or visitors could fake their address to dodge the rate limits.
const TRUST_PROXY = Number(process.env.TRUST_PROXY || 1);
if (!Number.isInteger(TRUST_PROXY) || TRUST_PROXY < 0) {
  console.error('TRUST_PROXY must be a whole number (0 locally, usually 1 on a hosting platform).');
  process.exit(1);
}

const app = createApp({ frontendOrigin: FRONTEND_ORIGIN, trustProxy: TRUST_PROXY });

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
