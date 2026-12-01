// Converts products and orders saved by the old one-of-a-kind version of the shop to the stock version.
// Safe to run more than once: records that are already converted are left alone.
//
// Usage (from the Backend folder):
//   node scripts/convertOldData.js            shows what would change, changes nothing
//   node scripts/convertOldData.js --apply    makes the changes
//
// Products: the old "status" becomes a stock count
//   available -> stock 1, reserved or sold -> stock 0. The old status field is removed.
// Orders: old orders become delivery orders with quantity 1 per item, line codes and a status history
//   pending -> awaiting_payment, confirmed -> to_ship, completed -> completed, cancelled -> cancelled
//   Old orders were cash on delivery, so completed ones count as paid on the day they were last changed.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const mongoose = require('mongoose');

const APPLY = process.argv.includes('--apply');
const OLD_STATUS_TO_STOCK = { available: 1, reserved: 0, sold: 0 };
const OLD_ORDER_STATUS = { pending: 'awaiting_payment', confirmed: 'to_ship', completed: 'completed', cancelled: 'cancelled' };

async function convertProducts(db) {
  const products = db.collection('products');
  const old = await products.find({ stock: { $exists: false } }).toArray();
  console.log(`Products without a stock count: ${old.length}`);

  for (const p of old) {
    const stock = OLD_STATUS_TO_STOCK[p.status] ?? 0;
    console.log(`  ${p.name} (${p.status || 'no status'}) -> stock ${stock}`);
    if (APPLY) {
      await products.updateOne({ _id: p._id }, { $set: { stock }, $unset: { status: '' } });
    }
  }

  // Products that already have stock but still carry the old field.
  const leftover = await products.countDocuments({ stock: { $exists: true }, status: { $exists: true } });
  if (leftover > 0) {
    console.log(`  Removing the old status field from ${leftover} product(s) that already have stock.`);
    if (APPLY) await products.updateMany({ status: { $exists: true } }, { $unset: { status: '' } });
  }
}

async function convertOrders(db) {
  const orders = db.collection('orders');
  const old = await orders.find({ fulfilment: { $exists: false } }).toArray();
  console.log(`Old orders to convert: ${old.length}`);

  for (const o of old) {
    const status = OLD_ORDER_STATUS[o.status] || 'awaiting_payment';
    const changedAt = o.updatedAt || o.createdAt || new Date();
    const paidAt = status === 'completed' || status === 'to_ship' ? changedAt : null;
    const reference = String(o.reference || '').replace(/^DS-/, 'PIT-');
    const items = (o.items || []).map((item, i) => ({
      ...item,
      quantity: item.quantity || 1,
      code: item.code || `${reference}-${i + 1}`,
    }));

    console.log(`  ${o.reference} (${o.status}) -> ${reference} (${status})`);
    if (!APPLY) continue;

    await orders.updateOne(
      { _id: o._id },
      {
        $set: {
          reference,
          fulfilment: 'delivery',
          items,
          status,
          statusChangedAt: changedAt,
          meetup: { location: '', notes: '' },
          payment: {
            method: 'cash',
            reference: (o.payment && o.payment.reference) || '',
            proofUploadedAt: null,
            rejectedReason: '',
            paidAt,
          },
          refund: { status: 'none', amount: 0, reference: '', note: '', at: null },
          history: [
            { status: OLD_ORDER_STATUS.pending, at: o.createdAt || changedAt, by: 'system', note: 'Order placed (old version of the shop).' },
            ...(status !== 'awaiting_payment'
              ? [{ status, at: changedAt, by: 'system', note: 'Converted from the old order status.' }]
              : []),
          ],
        },
      }
    );
  }
}

async function run() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is missing in Backend/.env.');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    const db = mongoose.connection.db;
    console.log(APPLY ? 'Converting...' : 'Dry run (nothing is changed). Add --apply to convert.');
    await convertProducts(db);
    await convertOrders(db);
    console.log(APPLY ? 'Done.' : 'Dry run finished. Run again with --apply to make these changes.');
  } catch (err) {
    console.error('Conversion failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

run();
