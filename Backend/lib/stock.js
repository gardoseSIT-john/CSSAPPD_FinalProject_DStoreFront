const Product = require('../models/product');

/**
 * Takes the pieces for an order: "take N only if N are left".
 * Each line is one atomic update that only matches while the product is for sale
 * and has at least that many pieces, so two buyers can never take the same last piece.
 *
 * lines: [{ id, quantity }]. Returns { taken: [{ product, quantity }], failed: [{ id, quantity }] }.
 * If anything failed, everything taken so far is given back before returning.
 */
async function takeStock(lines) {
  const sorted = [...lines].sort((a, b) => (a.id < b.id ? -1 : 1)); // same order for everyone
  const taken = [];
  const failed = [];

  for (const line of sorted) {
    const product = await Product.findOneAndUpdate(
      { _id: line.id, isActive: true, removedAt: null, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity } },
      { new: true }
    );
    if (product) taken.push({ product, quantity: line.quantity });
    else failed.push(line);
  }

  if (failed.length > 0) {
    await giveBack(taken.map((t) => ({ product: t.product._id, quantity: t.quantity })));
    return { taken: [], failed };
  }
  return { taken, failed };
}

/** Puts pieces back, e.g. when an order is cancelled. items: [{ product, quantity }] */
async function giveBack(items) {
  if (items.length === 0) return;
  await Product.bulkWrite(
    items.map((item) => ({
      updateOne: { filter: { _id: item.product }, update: { $inc: { stock: item.quantity } } },
    }))
  );
}

module.exports = { takeStock, giveBack };
