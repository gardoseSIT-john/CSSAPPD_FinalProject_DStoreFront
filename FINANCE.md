# Finance: what every number means

The Dashboard and Finance pages show numbers from one place: `GET /api/admin/stats`. They are all
calculated in `Backend/lib/finance.js`. This file explains each number in plain words, and
`Backend/test/finance.test.js` checks the worked example below, number by number.

If you change a rule, change `finance.js`, this file and the test together.

## When the shop counts money as received

| Order type | Money counts as received when… | Saved as |
|---|---|---|
| Delivery | the admin confirms the payment (the order moves to **To ship**) | `payment.paidAt` |
| Meet-up | the admin marks the order **Completed** (cash was paid at the meet-up) | `payment.paidAt` |

An order with a `paidAt` date is a **paid order**. Cancelling it later does not remove the date. Instead it
creates a **refund**, so the history stays true.

## Refunds

When a paid order is cancelled, it gets a refund with status **due** for the full order total.
When the admin sends the money back and records it (amount, reference, date), the refund becomes **done**.
A refund can be for less than the total (a partial refund). It can never be more.

## The numbers

| Number | Meaning |
|---|---|
| **Collected** | Total of all paid orders. All the money that ever came in. |
| **Refunded** | Total of refunds marked done. Money that went back out. |
| **Refunds owed** | Total of refunds still due. Money the shop holds but must send back. |
| **Net sales** | Collected − Refunded − Refunds owed. The money the shop keeps. This is the main balance. |
| **Awaiting payment** | Total of open orders that are not paid yet: *Waiting for confirmation*, *Meet-up confirmed*, *Waiting for payment*, *Checking payment*. Money that may still come in. |
| **Paid orders** | How many orders are paid (cancelled ones included). |
| **Average order** | Collected ÷ Paid orders. 0 when there are none. |
| **Items sold** | Pieces in paid orders that are **not** cancelled. |
| **Best seller** | The item name with the most pieces in paid, not-cancelled orders. A tie goes to the name first in A–Z order. |
| **Collected today** | Total of paid orders whose `paidAt` is today. |
| **Orders today** | Orders *placed* today, any status. |
| **Daily chart** (last 14 days) | For each day: collected (by `paidAt`), refunded (by refund date), and net = collected − refunded. |
| **Transactions** | Every payment (+) and every refund (−, "due" or "done"), newest first. |
| **Orders by status** | How many orders are in each status. |
| **Stale orders** | Open orders that have waited in one status too long (limits below). |
| **Cancel rate** | Cancelled ÷ (Completed + Cancelled), as a whole percent. 0 when nothing is finished yet. |

"Today" and the chart's days use the shop's time zone, `SHOP_TIMEZONE` in `Backend/.env`
(default `Asia/Manila`). So an order paid at 11:30 PM Manila time counts on that day, even though it is
already the next day in UTC.

### Stock numbers

Removed products are never counted.

| Number | Meaning |
|---|---|
| **Products** | Products that are not removed (hidden ones included). |
| **Hidden** | Products switched off in the store. |
| **Out of stock** | Products on sale (not hidden) with stock 0. |
| **Low stock** | Products on sale with 1 to 3 pieces left. |
| **Units in stock** | Pieces left across all products on sale. |
| **Stock value** | Σ (price × stock) for products on sale. What the stock would sell for. |

### Stale limits

| Status | Flag after |
|---|---|
| Waiting for confirmation (meet-up) | 24 hours |
| Meet-up confirmed | 72 hours |
| Waiting for payment | 24 hours |
| Checking payment | 12 hours |
| To ship | 48 hours |
| Shipped | 7 days |

The clock starts when the order entered its current status (`statusChangedAt`). The limits live in
`Backend/lib/orderRules.js`.

## Worked example

"Now" is **10 Dec 2026, 12:00 PM** Manila time. All times below are Manila time.

| Order | Type | Placed | Items | Total | What happened | Status |
|---|---|---|---|---|---|---|
| A | Delivery | 10 Dec 8:00 AM | Boxy Tee × 2 at ₱250 | ₱500 | Paid 10 Dec 9:00 AM | Completed |
| B | Delivery | 9 Dec 9:00 PM | Cargo Pants × 1 at ₱300 | ₱300 | Paid 9 Dec 11:30 PM, cancelled, refund of ₱300 done 10 Dec 10:00 AM | Cancelled |
| C | Meet-up | 7 Dec 2:00 PM | Coach Jacket × 1 at ₱450 | ₱450 | Completed (paid in cash) 8 Dec 3:00 PM | Completed |
| D | Delivery | 10 Dec 10:00 AM | Bucket Hat × 1 at ₱200 | ₱200 | Paid 10 Dec 10:30 AM, cancelled, refund ₱200 still due | Cancelled |
| E | Delivery | 10 Dec 8:30 AM | Boxy Tee × 1 at ₱250 | ₱250 | Not paid yet | Waiting for payment |
| F | Meet-up | 9 Dec 10:00 AM | Socks × 3 at ₱50 | ₱150 | Not confirmed yet | Waiting for confirmation |
| G | Delivery | 5 Dec 1:00 PM | Linen Shirt × 1 at ₱100 | ₱100 | Never paid, cancelled | Cancelled |

Products: Boxy Tee (on sale, stock 0, ₱250), Cargo Pants (on sale, stock 2, ₱300),
Socks (on sale, stock 10, ₱100), Coach Jacket (hidden, stock 5, ₱450), Old Hat (removed).

| Number | Working | Result |
|---|---|---|
| Collected | A 500 + B 300 + C 450 + D 200 | **₱1,450** |
| Refunded | B 300 | **₱300** |
| Refunds owed | D 200 | **₱200** |
| Net sales | 1,450 − 300 − 200 | **₱950** |
| Awaiting payment | E 250 + F 150 | **₱400** |
| Paid orders | A, B, C, D | **4** |
| Average order | 1,450 ÷ 4 | **₱362.50** |
| Items sold | A 2 + C 1 (B and D are cancelled) | **3** |
| Best seller | Boxy Tee 2, Coach Jacket 1 | **Boxy Tee (2)** |
| Collected today | A 500 + D 200 (B was paid on 9 Dec, Manila time) | **₱700** |
| Orders today | A, D, E | **3** |
| Chart, 10 Dec | collected 700, refunded 300 | **net ₱400** |
| Chart, 9 Dec | collected 300 | **net ₱300** |
| Chart, 8 Dec | collected 450 | **net ₱450** |
| Orders by status | completed 2, cancelled 3, waiting for payment 1, waiting for confirmation 1 | **7 orders** |
| Stale orders | F has waited 26 hours (limit 24). E has waited 3.5 hours (limit 24). | **1** |
| Cancel rate | 3 ÷ (2 + 3) | **60 %** |
| Products | not removed: Boxy Tee, Cargo Pants, Socks, Coach Jacket | **4** |
| Hidden | Coach Jacket | **1** |
| Out of stock | Boxy Tee | **1** |
| Low stock | Cargo Pants (2) | **1** |
| Units in stock | 0 + 2 + 10 (hidden Coach Jacket not counted) | **12** |
| Stock value | 0 × 250 + 2 × 300 + 10 × 100 | **₱1,600** |
