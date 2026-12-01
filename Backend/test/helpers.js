// Starts a throwaway MongoDB in memory and the API on a free port, for the tests.
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../app');
const Product = require('../models/product');
const Settings = require('../models/settings');

process.env.JWT_SECRET = 'test-secret';

async function startServer() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = jwt.sign({ sub: 'admin-id', username: 'tester' }, process.env.JWT_SECRET, { expiresIn: '1h' });

  async function call(method, path, body, { admin = false, form } = {}) {
    const headers = {};
    if (admin) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(base + path, { method, headers, body: payload });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, type };
  }

  async function stop() {
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
  }

  async function reset() {
    await mongoose.connection.db.dropDatabase();
    await Settings.create({ key: 'shop', meetupLocations: ['SM Baguio main entrance'] });
  }

  return { call, stop, reset };
}

let count = 0;
function makeProduct(overrides = {}) {
  count += 1;
  return Product.create({
    name: `Item ${count}`,
    size: 'M',
    price: 100,
    stock: 5,
    images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
    tags: ['tops'],
    ...overrides,
  });
}

const buyer = { name: 'Juan Dela Cruz', contactNumber: '0917 123 4567', email: '' };
const address = { line1: '12 Session Road', line2: '', city: 'Baguio', region: 'Benguet', postalCode: '2600', notes: '' };

function deliveryOrder(items) {
  return { items, fulfilment: 'delivery', customer: buyer, delivery: address, acceptedTerms: true };
}

function meetupOrder(items) {
  return {
    items,
    fulfilment: 'meetup',
    customer: buyer,
    meetup: { location: 'SM Baguio main entrance', notes: '' },
    acceptedTerms: true,
  };
}

// The smallest valid PNG (1x1 pixel).
const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex'
);

module.exports = { startServer, makeProduct, deliveryOrder, meetupOrder, buyer, PNG };
