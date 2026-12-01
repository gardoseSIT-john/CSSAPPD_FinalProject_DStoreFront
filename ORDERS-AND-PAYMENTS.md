# Orders and payments

How an order moves from "placed" to "completed", who does each step, and how money and stock follow it.
The rules live in `Backend/lib/orderRules.js`. The server refuses any step that is not in the tables below.

## Two kinds of order

| | Delivery | Meet-up |
|---|---|---|
| Buyer gives | Address | A meet-up place from the admin's list (Settings) |
| Buyer pays | With the shop QR (GCash or similar), right after ordering, then sends a screenshot | Cash, when they meet |
| Money counts for the shop | When the admin approves the payment | When the admin marks the order completed |

## References and line codes

- Every order gets a reference like **PIT-K7M2QX** (easy-to-read letters and digits, no 0/O/1/I).
- Every line of the order gets a line code: **PIT-K7M2QX-1**, **PIT-K7M2QX-2**, … Use it when packing or
  when a buyer asks about one item.

## Stock

- Each product has **one size** and a **stock** count (pieces left).
- Placing an order takes the pieces at once: *take N only if N are left*. Each line is one database step
  that only works while enough pieces are left, so two buyers can never get the same last piece. If any line
  fails, everything already taken for that order is put back and the buyer is told how many are left.
- **Cancelling** an order (any time, any reason) puts its pieces back.
- Completing an order does not change stock (the pieces were taken when it was placed).
- The admin's quick stock edit only saves if the stock is still what the admin saw. If an order came in
  meanwhile, nothing is saved and the admin sees the new number.

## Delivery path

| Status (buyer sees) | Means | Next steps (by the admin unless noted) |
|---|---|---|
| **Waiting for payment** | Order placed, not paid yet | Buyer sends a screenshot → *Checking payment*. Admin: **Mark as paid** (paid another way, e.g. Messenger) → *To ship*, or **Cancel** |
| **Checking payment** | Screenshot received | **Approve payment** → *To ship* (money counts now). **Reject payment** with a note → back to *Waiting for payment* (the buyer sees the note). **Cancel** |
| **To ship** | Paid, being packed | **Mark shipped** (optional courier / tracking note, shown to the buyer) → *Shipped*, or **Cancel** (refund due) |
| **Shipped** | On its way | **Mark delivered** → *Completed*, or **Failed / returned** → *Cancelled* (refund due) |
| **Completed** | Done | — |
| **Cancelled** | Stopped, stock back | Record the refund if one is due |

## Meet-up path

| Status | Means | Next steps |
|---|---|---|
| **Waiting for confirmation** | Placed, the shop agrees a day and time with the buyer | **Confirm meet-up** → *Meet-up confirmed*, or **Cancel** |
| **Meet-up confirmed** | Day and time agreed | **Completed, paid in cash** → *Completed* (money counts now), or **Cancel** (no-show) |
| **Completed** | Met and paid | — |
| **Cancelled** | Stopped, stock back | — |

Completed and cancelled orders can never move again.

## Status history

Every step is saved on the order with the time, who did it (buyer, admin or system) and the note.
The buyer sees the history on **Track order**. The admin sees it under each order.

## The payment screenshot

- The buyer sends it from the order confirmation page or from **Track order**.
- The server checks it before keeping it: one file, at most 5 MB, and it must really be a JPG, PNG or WebP
  (the file's first bytes are checked, not its name).
- It is stored in the database, never on a public link. Only a logged-in admin can open it
  (**View screenshot** on the order).
- The buyer can send a new one while the payment is being checked. The new one replaces the old one.
- The **reference number** from the buyer's receipt is optional.

### Same reference number on two orders

If two orders carry the same payment reference number (letter case and spaces at the ends ignored), both get a red
**Same payment ref as …** badge and show under **Needs attention**. It often means one payment was used
for two orders. Check before approving.

## Refunds

Cancelling an order the shop already has money for sets **Refund due** for the full total. Send the money
back first, then press **Record refund** and fill in the amount (it can be less than the total, never more),
the refund reference and a note. The refund then shows as done, and Finance counts it.

## Stale orders

An open order that waits in one status too long gets a **Stale** badge and shows under **Needs attention**:
waiting for confirmation 24 h, meet-up confirmed 72 h, waiting for payment 24 h, checking payment 12 h,
to ship 48 h, shipped 7 days. Nothing happens automatically. The admin moves the order along or cancels it.

## Track order (buyers)

At `/track` the buyer types the order reference and the contact number used for the order. Spaces, dashes
and letter case don't matter. Both must match, so nobody can look up someone else's order with only the
reference. The page shows the status, progress, items with line codes, history, and the payment step
while the order waits for payment.

## Limits that slow down abuse

Per device, every 15 minutes: 20 orders, 40 order lookups, 10 screenshot uploads, 5 failed admin logins.
Restarting the API resets the counters.

## No QR yet? Messenger fallback

If the admin hasn't uploaded a QR in Settings, buyers are told to message the shop for payment details.
When the buyer pays and sends the screenshot on Messenger, the admin uses **Mark as paid** on the order and
writes how it was paid in the note.
