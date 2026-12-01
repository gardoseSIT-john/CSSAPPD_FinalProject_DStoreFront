// The order rules in one place: statuses, which step can follow which, and when an order is "stale".
// ORDERS-AND-PAYMENTS.md explains these in plain words. Keep both in step.

const FULFILMENT_TYPES = ['delivery', 'meetup'];

const ORDER_STATUSES = [
  // meet-up path
  'pending', // placed, the shop still has to confirm the meet-up
  'confirmed', // meet-up agreed, buyer pays cash when they meet
  // delivery path
  'awaiting_payment', // placed, buyer still has to pay with the shop QR
  'payment_review', // buyer sent a payment screenshot, the shop checks it
  'to_ship', // payment confirmed, the shop packs the order
  'shipped', // on its way
  // both
  'completed',
  'cancelled',
];

const STATUS_LABELS = {
  pending: 'Waiting for confirmation',
  confirmed: 'Meet-up confirmed',
  awaiting_payment: 'Waiting for payment',
  payment_review: 'Checking payment',
  to_ship: 'To ship',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

// The first status of a new order.
const FIRST_STATUS = { delivery: 'awaiting_payment', meetup: 'pending' };

// The steps the ADMIN may take, from each status. (The buyer's only step is sending a
// payment screenshot, which moves awaiting_payment -> payment_review. See routes/orders.js.)
const ADMIN_STEPS = {
  delivery: {
    awaiting_payment: ['to_ship', 'cancelled'], // to_ship here = paid some other way (e.g. Messenger)
    payment_review: ['to_ship', 'awaiting_payment', 'cancelled'], // approve, reject, cancel
    to_ship: ['shipped', 'cancelled'],
    shipped: ['completed', 'cancelled'], // cancelled here = failed delivery or returned
    completed: [],
    cancelled: [],
  },
  meetup: {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['completed', 'cancelled'], // completed = met up and paid in cash
    completed: [],
    cancelled: [],
  },
};

/** True when the admin may move an order of this type from one status to the other. */
function canAdminMove(fulfilment, from, to) {
  const steps = ADMIN_STEPS[fulfilment] && ADMIN_STEPS[fulfilment][from];
  return Array.isArray(steps) && steps.includes(to);
}

/**
 * Moving to this status means the shop now has the money:
 * a delivery order whose payment was confirmed, or a meet-up order that was completed (cash).
 */
function paymentArrivesWith(fulfilment, from, to) {
  if (fulfilment === 'delivery') return to === 'to_ship' && (from === 'awaiting_payment' || from === 'payment_review');
  return to === 'completed';
}

// An open order that sits in one status longer than this gets a "stale" flag in the admin.
const STALE_AFTER_HOURS = {
  pending: 24,
  confirmed: 72,
  awaiting_payment: 24,
  payment_review: 12,
  to_ship: 48,
  shipped: 168, // 7 days
};

/** Returns null, or a short reason when the order has waited too long in its status. */
function staleReason(order, now = new Date()) {
  const limit = STALE_AFTER_HOURS[order.status];
  if (!limit) return null;
  const since = new Date(order.statusChangedAt || order.createdAt);
  const hours = (now - since) / 3_600_000;
  if (hours < limit) return null;
  const waited = hours >= 48 ? `${Math.floor(hours / 24)} days` : `${Math.floor(hours)} hours`;
  return `${STATUS_LABELS[order.status]} for ${waited} (limit ${limit} hours)`;
}

module.exports = {
  FULFILMENT_TYPES,
  ORDER_STATUSES,
  STATUS_LABELS,
  FIRST_STATUS,
  ADMIN_STEPS,
  STALE_AFTER_HOURS,
  canAdminMove,
  paymentArrivesWith,
  staleReason,
};
