// Checks the worked example in FINANCE.md, number by number. No database needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { computeStats } = require('../lib/finance');

const t = (s) => new Date(`2026-12-${s}+08:00`); // Manila time
const NOW = t('10T12:00:00');

function order(o) {
  const items = o.items.map(([name, quantity, price]) => ({ name, quantity, price }));
  return {
    _id: o.ref,
    reference: o.ref,
    fulfilment: o.type,
    items,
    total: items.reduce((s, i) => s + i.quantity * i.price, 0),
    status: o.status,
    createdAt: o.placed,
    updatedAt: o.placed,
    statusChangedAt: o.changed || o.placed,
    payment: { method: o.type === 'delivery' ? 'qr' : 'cash', paidAt: o.paidAt || null },
    refund: o.refund || { status: 'none', amount: 0, at: null },
  };
}

const orders = [
  order({ ref: 'A', type: 'delivery', placed: t('10T08:00:00'), items: [['Boxy Tee', 2, 250]], paidAt: t('10T09:00:00'), status: 'completed' }),
  order({
    ref: 'B',
    type: 'delivery',
    placed: t('09T21:00:00'),
    items: [['Cargo Pants', 1, 300]],
    paidAt: t('09T23:30:00'),
    status: 'cancelled',
    refund: { status: 'done', amount: 300, at: t('10T10:00:00') },
  }),
  order({ ref: 'C', type: 'meetup', placed: t('07T14:00:00'), items: [['Coach Jacket', 1, 450]], paidAt: t('08T15:00:00'), status: 'completed' }),
  order({
    ref: 'D',
    type: 'delivery',
    placed: t('10T10:00:00'),
    items: [['Bucket Hat', 1, 200]],
    paidAt: t('10T10:30:00'),
    status: 'cancelled',
    refund: { status: 'due', amount: 200, at: null },
  }),
  order({ ref: 'E', type: 'delivery', placed: t('10T08:30:00'), items: [['Boxy Tee', 1, 250]], status: 'awaiting_payment' }),
  order({ ref: 'F', type: 'meetup', placed: t('09T10:00:00'), items: [['Socks', 3, 50]], status: 'pending' }),
  order({ ref: 'G', type: 'delivery', placed: t('05T13:00:00'), items: [['Linen Shirt', 1, 100]], status: 'cancelled' }),
];

const products = [
  { name: 'Boxy Tee', isActive: true, stock: 0, price: 250, removedAt: null },
  { name: 'Cargo Pants', isActive: true, stock: 2, price: 300, removedAt: null },
  { name: 'Socks', isActive: true, stock: 10, price: 100, removedAt: null },
  { name: 'Coach Jacket', isActive: false, stock: 5, price: 450, removedAt: null },
  { name: 'Old Hat', isActive: true, stock: 9, price: 999, removedAt: t('01T00:00:00') },
];

const stats = computeStats(orders, products, { now: NOW, timeZone: 'Asia/Manila' });

test('money numbers match FINANCE.md', () => {
  assert.equal(stats.money.collected, 1450);
  assert.equal(stats.money.refunded, 300);
  assert.equal(stats.money.refundsOwed, 200);
  assert.equal(stats.money.netSales, 950);
  assert.equal(stats.money.awaitingPayment, 400);
  assert.equal(stats.money.paidOrders, 4);
  assert.equal(stats.money.averageOrder, 362.5);
  assert.equal(stats.money.itemsSold, 3);
  assert.deepEqual(stats.money.bestSeller, { name: 'Boxy Tee', pieces: 2 });
});

test('today uses the shop time zone', () => {
  assert.equal(stats.today.collected, 700);
  assert.equal(stats.today.orders, 3);
});

test('daily chart matches FINANCE.md', () => {
  assert.equal(stats.chart.length, 14);
  const day = (d) => stats.chart.find((c) => c.day === d);
  assert.deepEqual(day('2026-12-10'), { day: '2026-12-10', collected: 700, refunded: 300, net: 400 });
  assert.deepEqual(day('2026-12-09'), { day: '2026-12-09', collected: 300, refunded: 0, net: 300 });
  assert.deepEqual(day('2026-12-08'), { day: '2026-12-08', collected: 450, refunded: 0, net: 450 });
  assert.equal(stats.chart.at(-1).day, '2026-12-10', 'the chart ends today');
});

test('order numbers match FINANCE.md', () => {
  assert.equal(stats.orders.total, 7);
  assert.equal(stats.orders.byStatus.completed, 2);
  assert.equal(stats.orders.byStatus.cancelled, 3);
  assert.equal(stats.orders.byStatus.awaiting_payment, 1);
  assert.equal(stats.orders.byStatus.pending, 1);
  assert.equal(stats.orders.stale, 1);
  assert.equal(stats.orders.cancelRate, 60);
});

test('stock numbers match FINANCE.md', () => {
  assert.deepEqual(stats.stock, { products: 4, hidden: 1, outOfStock: 1, lowStock: 1, units: 12, value: 1600 });
});

test('transactions list every payment and refund, newest first', () => {
  const summary = stats.transactions.map((x) => `${x.reference}:${x.kind}:${x.amount}`);
  assert.equal(summary.length, 6); // 4 payments, 2 refunds
  assert.ok(summary.includes('B:refund:-300'));
  assert.ok(summary.includes('D:refund_due:-200'));
  const times = stats.transactions.filter((x) => x.kind !== 'refund_due').map((x) => new Date(x.at).getTime());
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
});

test('an empty shop gives zeros, not errors', () => {
  const empty = computeStats([], [], { now: NOW });
  assert.equal(empty.money.averageOrder, 0);
  assert.equal(empty.money.bestSeller, null);
  assert.equal(empty.orders.cancelRate, 0);
});
