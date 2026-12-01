const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Order = require('../models/order');
const Product = require('../models/product');
const { startServer, makeProduct, deliveryOrder, meetupOrder, buyer, PNG } = require('./helpers');

let api;
before(async () => {
  api = await startServer();
});
after(async () => api.stop());
beforeEach(async () => api.reset());

async function place(body) {
  const res = await api.call('POST', '/orders', body);
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return Order.findOne({ reference: res.data.reference });
}

function proofForm(reference, { contactNumber = buyer.contactNumber, file = PNG, type = 'image/png', paymentReference = '' } = {}) {
  const form = new FormData();
  form.set('reference', reference);
  form.set('contactNumber', contactNumber);
  form.set('paymentReference', paymentReference);
  if (file) form.set('proof', new Blob([file], { type }), 'receipt.png');
  return form;
}

const move = (order, status, note) =>
  api.call('PATCH', `/admin/orders/${order.id}/status`, { status, note }, { admin: true });

test('a delivery order goes from placed to completed', async () => {
  const p = await makeProduct({ stock: 3, price: 300 });
  const order = await place(deliveryOrder([{ id: p.id, quantity: 2 }]));
  assert.equal(order.status, 'awaiting_payment');
  assert.equal(order.items[0].code, `${order.reference}-1`);

  const sent = await api.call('POST', '/orders/payment-proof', null, {
    form: proofForm(order.reference, { paymentReference: 'GC-123' }),
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  assert.equal(sent.data.status, 'payment_review');

  const approved = await move(order, 'to_ship');
  assert.equal(approved.status, 200);
  assert.ok(approved.data.payment.paidAt, 'payment counts from the moment it is confirmed');

  assert.equal((await move(order, 'shipped')).status, 200);
  const done = await move(order, 'completed');
  assert.equal(done.data.status, 'completed');
  assert.deepEqual(
    done.data.history.map((h) => h.status),
    ['awaiting_payment', 'payment_review', 'to_ship', 'shipped', 'completed']
  );
  assert.equal((await Product.findById(p.id)).stock, 1);
});

test('a meet-up order goes from placed to completed and counts as paid when completed', async () => {
  const p = await makeProduct({ stock: 1 });
  const order = await place(meetupOrder([{ id: p.id, quantity: 1 }]));
  assert.equal(order.status, 'pending');
  assert.equal(order.payment.method, 'cash');

  assert.equal((await move(order, 'confirmed')).status, 200);
  const done = await move(order, 'completed');
  assert.equal(done.data.status, 'completed');
  assert.ok(done.data.payment.paidAt);
});

test('a meet-up location must come from the settings list', async () => {
  const p = await makeProduct();
  const body = meetupOrder([{ id: p.id, quantity: 1 }]);
  body.meetup.location = 'My house';
  const res = await api.call('POST', '/orders', body);
  assert.equal(res.status, 400);
  assert.equal((await Product.findById(p.id)).stock, 5);
});

test('steps that skip the path are refused', async () => {
  const p = await makeProduct();
  const delivery = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  assert.equal((await move(delivery, 'shipped')).status, 409);
  assert.equal((await move(delivery, 'completed')).status, 409);
  assert.equal((await move(delivery, 'confirmed')).status, 409, 'meet-up step on a delivery order');

  const meetup = await place(meetupOrder([{ id: p.id, quantity: 1 }]));
  assert.equal((await move(meetup, 'to_ship')).status, 409);
  assert.equal((await move(meetup, 'completed')).status, 409);
});

test('finished orders cannot move again', async () => {
  const p = await makeProduct();
  const order = await place(meetupOrder([{ id: p.id, quantity: 1 }]));
  await move(order, 'cancelled');
  for (const status of ['pending', 'confirmed', 'completed', 'cancelled']) {
    assert.equal((await move(order, status)).status, 409);
  }
});

test('rejecting a payment needs a note, and sends the order back to waiting for payment', async () => {
  const p = await makeProduct();
  const order = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  await api.call('POST', '/orders/payment-proof', null, { form: proofForm(order.reference) });

  assert.equal((await move(order, 'awaiting_payment')).status, 400);
  const rejected = await move(order, 'awaiting_payment', 'Amount does not match.');
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.payment.rejectedReason, 'Amount does not match.');

  const tracked = await api.call('POST', '/orders/track', { reference: order.reference, contactNumber: buyer.contactNumber });
  assert.equal(tracked.data.payment.rejectedReason, 'Amount does not match.');
});

test('cancelling gives the stock back; a paid order also gets a refund due, then recorded', async () => {
  const p = await makeProduct({ stock: 4, price: 150 });
  const unpaid = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  const paid = await place(deliveryOrder([{ id: p.id, quantity: 2 }]));
  assert.equal((await Product.findById(p.id)).stock, 1);

  const cancelledUnpaid = await move(unpaid, 'cancelled', 'Buyer changed their mind.');
  assert.equal(cancelledUnpaid.data.refund.status, 'none');
  assert.equal((await Product.findById(p.id)).stock, 2);

  await move(paid, 'to_ship'); // paid through Messenger
  const cancelledPaid = await move(paid, 'cancelled', 'Out of stock after all.');
  assert.equal(cancelledPaid.data.refund.status, 'due');
  assert.equal(cancelledPaid.data.refund.amount, 300);
  assert.equal((await Product.findById(p.id)).stock, 4);

  const tooMuch = await api.call('PATCH', `/admin/orders/${paid.id}/refund`, { amount: 301 }, { admin: true });
  assert.equal(tooMuch.status, 400);
  const refunded = await api.call(
    'PATCH',
    `/admin/orders/${paid.id}/refund`,
    { amount: 300, reference: 'GC-REFUND-9' },
    { admin: true }
  );
  assert.equal(refunded.status, 200);
  assert.equal(refunded.data.refund.status, 'done');
  assert.ok(refunded.data.refund.at);
  const again = await api.call('PATCH', `/admin/orders/${paid.id}/refund`, { amount: 300 }, { admin: true });
  assert.equal(again.status, 409);
});

test('tracking needs the matching contact number', async () => {
  const p = await makeProduct();
  const order = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));

  const wrong = await api.call('POST', '/orders/track', { reference: order.reference, contactNumber: '0999 000 0000' });
  assert.equal(wrong.status, 404);

  // Spaces and dashes don't matter, the reference is not case-sensitive.
  const right = await api.call('POST', '/orders/track', {
    reference: order.reference.toLowerCase(),
    contactNumber: '0917-123-4567',
  });
  assert.equal(right.status, 200);
  assert.equal(right.data.statusLabel, 'Waiting for payment');
  assert.equal(right.data.customer.contactNumber, undefined, 'the contact number is not sent back');
});

test('payment screenshots: only real images, kept private, admin can open them', async () => {
  const p = await makeProduct();
  const order = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));

  const fake = await api.call('POST', '/orders/payment-proof', null, {
    form: proofForm(order.reference, { file: Buffer.from('<script>alert(1)</script>'), type: 'image/png' }),
  });
  assert.equal(fake.status, 400);

  const none = await api.call('POST', '/orders/payment-proof', null, { form: proofForm(order.reference, { file: null }) });
  assert.equal(none.status, 400);

  const wrongPhone = await api.call('POST', '/orders/payment-proof', null, {
    form: proofForm(order.reference, { contactNumber: '0999 000 0000' }),
  });
  assert.equal(wrongPhone.status, 404);

  const ok = await api.call('POST', '/orders/payment-proof', null, { form: proofForm(order.reference) });
  assert.equal(ok.status, 201);

  assert.equal((await api.call('GET', `/admin/orders/${order.id}/proof`)).status, 401);
  const image = await api.call('GET', `/admin/orders/${order.id}/proof`, undefined, { admin: true });
  assert.equal(image.status, 200);
  assert.equal(image.type, 'image/png');
  assert.ok(image.data.equals(PNG));
});

test('meet-up orders cannot send a payment screenshot', async () => {
  const p = await makeProduct();
  const order = await place(meetupOrder([{ id: p.id, quantity: 1 }]));
  const res = await api.call('POST', '/orders/payment-proof', null, { form: proofForm(order.reference) });
  assert.equal(res.status, 409);
});

test('the same payment reference on two orders is flagged', async () => {
  const p = await makeProduct();
  const a = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  const b = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  const c = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  await api.call('POST', '/orders/payment-proof', null, { form: proofForm(a.reference, { paymentReference: 'gc 555' }) });
  await api.call('POST', '/orders/payment-proof', null, { form: proofForm(b.reference, { paymentReference: 'GC 555 ' }) });
  await api.call('POST', '/orders/payment-proof', null, { form: proofForm(c.reference, { paymentReference: 'GC 777' }) });

  const list = await api.call('GET', '/admin/orders', undefined, { admin: true });
  const byRef = new Map(list.data.map((o) => [o.reference, o]));
  assert.deepEqual(byRef.get(a.reference).duplicateReferenceOf, [b.reference]);
  assert.deepEqual(byRef.get(b.reference).duplicateReferenceOf, [a.reference]);
  assert.deepEqual(byRef.get(c.reference).duplicateReferenceOf, []);
});

test('orders waiting too long are flagged as stale', async () => {
  const p = await makeProduct();
  const order = await place(deliveryOrder([{ id: p.id, quantity: 1 }]));
  await Order.updateOne({ _id: order._id }, { $set: { statusChangedAt: new Date(Date.now() - 25 * 3_600_000) } });
  const list = await api.call('GET', '/admin/orders', undefined, { admin: true });
  assert.match(list.data[0].stale, /Waiting for payment for 25 hours/);
});

test('admin order routes need a login', async () => {
  assert.equal((await api.call('GET', '/admin/orders')).status, 401);
  assert.equal((await api.call('GET', '/admin/stats')).status, 401);
  assert.equal((await api.call('PUT', '/admin/settings', { meetupLocations: [] })).status, 401);
});
