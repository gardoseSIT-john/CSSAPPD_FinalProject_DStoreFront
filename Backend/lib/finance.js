// Every money and count number the admin sees (Dashboard and Finance) is worked out here.
// FINANCE.md describes each one in plain words, and test/finance.test.js checks them.
// Change a rule here and in FINANCE.md together.

const { staleReason, STATUS_LABELS } = require('./orderRules');

const LOW_STOCK = 3; // a product with this many pieces or fewer counts as "low stock"
const CHART_DAYS = 14;
const OPEN_UNPAID = ['pending', 'confirmed', 'awaiting_payment', 'payment_review'];

const round2 = (n) => Math.round(n * 100) / 100;

/** The calendar day (YYYY-MM-DD) of a moment, in the shop's time zone. */
function dayKey(date, timeZone) {
  // en-CA prints dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(date)
  );
}

/** The last `count` days ending today, oldest first, as YYYY-MM-DD in the shop's time zone. */
function lastDays(now, count, timeZone) {
  const keys = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(dayKey(new Date(now.getTime() - i * 86_400_000), timeZone));
  }
  return [...new Set(keys)];
}

/**
 * orders, products: plain objects (lean() results or toObject()).
 * now: the moment "today" is measured from. timeZone: e.g. 'Asia/Manila'.
 */
function computeStats(orders, products, { now = new Date(), timeZone = 'Asia/Manila' } = {}) {
  const today = dayKey(now, timeZone);

  // ---------- money ----------
  const paid = orders.filter((o) => o.payment && o.payment.paidAt);
  const collected = round2(paid.reduce((sum, o) => sum + o.total, 0));
  const refunded = round2(
    orders.filter((o) => o.refund && o.refund.status === 'done').reduce((sum, o) => sum + o.refund.amount, 0)
  );
  const refundsOwed = round2(
    orders.filter((o) => o.refund && o.refund.status === 'due').reduce((sum, o) => sum + o.refund.amount, 0)
  );
  const netSales = round2(collected - refunded - refundsOwed);

  const openUnpaid = orders.filter((o) => OPEN_UNPAID.includes(o.status));
  const awaitingPayment = round2(openUnpaid.reduce((sum, o) => sum + o.total, 0));

  // Kept sales: paid and not cancelled. These are the pieces that really left the shop.
  const kept = paid.filter((o) => o.status !== 'cancelled');
  const itemsSold = kept.reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0);
  const averageOrder = paid.length > 0 ? round2(collected / paid.length) : 0;

  const pieces = new Map();
  for (const o of kept) {
    for (const item of o.items) {
      pieces.set(item.name, (pieces.get(item.name) || 0) + item.quantity);
    }
  }
  const best = [...pieces.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  // ---------- today ----------
  const collectedToday = round2(
    paid.filter((o) => dayKey(o.payment.paidAt, timeZone) === today).reduce((sum, o) => sum + o.total, 0)
  );
  const ordersToday = orders.filter((o) => dayKey(o.createdAt, timeZone) === today).length;

  // ---------- chart: money in and out per day ----------
  const days = lastDays(now, CHART_DAYS, timeZone);
  const chart = days.map((day) => {
    const inflow = paid.filter((o) => dayKey(o.payment.paidAt, timeZone) === day).reduce((s, o) => s + o.total, 0);
    const outflow = orders
      .filter((o) => o.refund && o.refund.status === 'done' && o.refund.at && dayKey(o.refund.at, timeZone) === day)
      .reduce((s, o) => s + o.refund.amount, 0);
    return { day, collected: round2(inflow), refunded: round2(outflow), net: round2(inflow - outflow) };
  });

  // ---------- transactions: every payment and refund, newest first ----------
  const transactions = [];
  for (const o of paid) {
    transactions.push({
      at: o.payment.paidAt,
      kind: 'payment',
      reference: o.reference,
      method: o.payment.method,
      amount: round2(o.total),
      orderId: String(o._id),
    });
  }
  for (const o of orders) {
    if (o.refund && o.refund.status !== 'none') {
      transactions.push({
        at: o.refund.at || o.updatedAt,
        kind: o.refund.status === 'done' ? 'refund' : 'refund_due',
        reference: o.reference,
        method: o.payment.method,
        amount: -round2(o.refund.amount),
        orderId: String(o._id),
      });
    }
  }
  transactions.sort((a, b) => new Date(b.at) - new Date(a.at));

  // ---------- orders ----------
  const byStatus = {};
  for (const status of Object.keys(STATUS_LABELS)) byStatus[status] = 0;
  for (const o of orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
  const stale = orders.filter((o) => staleReason(o, now)).length;
  const finished = byStatus.completed + byStatus.cancelled;
  const cancelRate = finished > 0 ? Math.round((byStatus.cancelled / finished) * 100) : 0;

  // ---------- stock (products that are not removed) ----------
  const live = products.filter((p) => !p.removedAt);
  const onSale = live.filter((p) => p.isActive);
  const stock = {
    products: live.length,
    hidden: live.filter((p) => !p.isActive).length,
    outOfStock: onSale.filter((p) => p.stock <= 0).length,
    lowStock: onSale.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK).length,
    units: onSale.reduce((sum, p) => sum + p.stock, 0),
    value: round2(onSale.reduce((sum, p) => sum + p.stock * p.price, 0)),
  };

  return {
    generatedAt: now.toISOString(),
    timeZone,
    lowStockLimit: LOW_STOCK,
    money: {
      collected,
      refunded,
      refundsOwed,
      netSales,
      awaitingPayment,
      averageOrder,
      paidOrders: paid.length,
      itemsSold,
      bestSeller: best ? { name: best[0], pieces: best[1] } : null,
    },
    today: { collected: collectedToday, orders: ordersToday },
    chart,
    transactions,
    orders: { total: orders.length, byStatus, stale, cancelRate },
    stock,
  };
}

module.exports = { computeStats, dayKey, LOW_STOCK, CHART_DAYS };
