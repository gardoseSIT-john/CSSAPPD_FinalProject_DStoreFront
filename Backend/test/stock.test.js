const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Product = require('../models/product');
const { startServer, makeProduct, deliveryOrder, meetupOrder } = require('./helpers');

let api;
before(async () => {
  api = await startServer();
});
after(async () => api.stop());
beforeEach(async () => api.reset());

const stockOf = async (id) => (await Product.findById(id)).stock;

test('buying 2 of an item drops its stock by 2', async () => {
  const p = await makeProduct({ stock: 5, price: 250 });
  const res = await api.call('POST', '/orders', deliveryOrder([{ id: p.id, quantity: 2 }]));
  assert.equal(res.status, 201);
  assert.match(res.data.reference, /^PIT-[A-Z0-9]{6}$/);
  assert.equal(res.data.total, 500);
  assert.equal(await stockOf(p.id), 3);
});

test('an order for more than is left is refused and takes nothing', async () => {
  const a = await makeProduct({ stock: 5 });
  const b = await makeProduct({ stock: 1 });
  const res = await api.call('POST', '/orders', deliveryOrder([{ id: a.id, quantity: 2 }, { id: b.id, quantity: 2 }]));
  assert.equal(res.status, 409);
  assert.deepEqual(res.data.unavailable, [{ id: b.id, name: b.name, wanted: 2, available: 1 }]);
  assert.equal(await stockOf(a.id), 5, 'stock taken for the other line was given back');
  assert.equal(await stockOf(b.id), 1);
});

test('two buyers racing for the last piece: exactly one gets it', async () => {
  const p = await makeProduct({ stock: 1 });
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api.call('POST', '/orders', deliveryOrder([{ id: p.id, quantity: 1 }])))
  );
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 4);
  assert.equal(await stockOf(p.id), 0);
});

test('the same item listed twice is added up', async () => {
  const p = await makeProduct({ stock: 3 });
  const res = await api.call('POST', '/orders', meetupOrder([{ id: p.id, quantity: 1 }, { id: p.id, quantity: 2 }]));
  assert.equal(res.status, 201);
  assert.equal(await stockOf(p.id), 0);
});

test('hidden and removed products cannot be bought', async () => {
  const hidden = await makeProduct({ isActive: false });
  const removed = await makeProduct({ removedAt: new Date() });
  for (const p of [hidden, removed]) {
    const res = await api.call('POST', '/orders', deliveryOrder([{ id: p.id, quantity: 1 }]));
    assert.equal(res.status, 409);
    assert.equal(res.data.unavailable[0].available, 0);
    assert.equal(await stockOf(p.id), 5);
  }
});

test('bad quantities are refused before any stock is taken', async () => {
  const p = await makeProduct({ stock: 50 });
  for (const quantity of [0, -1, 1.5, '2', 21]) {
    const res = await api.call('POST', '/orders', deliveryOrder([{ id: p.id, quantity }]));
    assert.equal(res.status, 400, `quantity ${quantity}`);
  }
  assert.equal(await stockOf(p.id), 50);
});

test('missing buyer details are refused before any stock is taken', async () => {
  const p = await makeProduct({ stock: 2 });
  const order = deliveryOrder([{ id: p.id, quantity: 1 }]);
  order.delivery = { ...order.delivery, city: '' };
  const res = await api.call('POST', '/orders', order);
  assert.equal(res.status, 400);
  assert.ok(res.data.errors.includes('City is required.'));
  assert.equal(await stockOf(p.id), 2);
});

test('the quick stock edit only applies when the stock is still what the admin saw', async () => {
  const p = await makeProduct({ stock: 4 });
  // A buyer takes one while the admin's table still shows 4.
  await api.call('POST', '/orders', deliveryOrder([{ id: p.id, quantity: 1 }]));

  const stale = await api.call('PATCH', `/products/${p.id}/stock`, { stock: 10, expectedStock: 4 }, { admin: true });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.stock, 3);
  assert.equal(await stockOf(p.id), 3);

  const fresh = await api.call('PATCH', `/products/${p.id}/stock`, { stock: 10, expectedStock: 3 }, { admin: true });
  assert.equal(fresh.status, 200);
  assert.equal(await stockOf(p.id), 10);
});

test('the quick stock edit needs an admin and a whole number', async () => {
  const p = await makeProduct();
  assert.equal((await api.call('PATCH', `/products/${p.id}/stock`, { stock: 3, expectedStock: 5 })).status, 401);
  for (const stock of [-1, 2.5, '3']) {
    const res = await api.call('PATCH', `/products/${p.id}/stock`, { stock, expectedStock: 5 }, { admin: true });
    assert.equal(res.status, 400);
  }
});

test('sold-out items stay visible in the shop with stock 0', async () => {
  const p = await makeProduct({ stock: 0 });
  const list = await api.call('GET', '/products');
  assert.equal(list.status, 200);
  assert.equal(list.data.find((x) => x._id === p.id).stock, 0);
});
