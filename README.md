# PITSTOP

An online shop with an admin panel. Buyers browse, pick quantities, and order by **delivery** (pay with the
shop QR and send a screenshot) or **meet-up** (pay cash). The seller runs everything from the admin panel:
products and stock, orders and payments, refunds, settings, and the numbers.

| Document | What's in it |
|---|---|
| [SETUP.md](SETUP.md) | Install, settings, first admin, running it, tests, going online |
| [ORDERS-AND-PAYMENTS.md](ORDERS-AND-PAYMENTS.md) | Order types, every status and step, stock, screenshots, refunds |
| [FINANCE.md](FINANCE.md) | What every Dashboard and Finance number means, with a worked example |

## Quick start

```bash
npm install
```

```bash
cd Backend && npm install && cp .env.example .env
```

Fill in `Backend/.env` (see SETUP.md), then `npm start` in `Backend/` and `npm start` in the project root.
Open http://localhost:4200.

## Tests

```bash
cd Backend && npm test
```

```bash
npm test -- --watch=false
```

## Where things are

| Folder | |
|---|---|
| `src/app/components/shop-window/` | Home page, product cards, hero, collections, quantity picker |
| `src/app/components/product-details/` | Product page |
| `src/app/components/cart/` | Cart |
| `src/app/components/checkout/` | Checkout popup, payment step, confirmation, Track order |
| `src/app/components/admin-*` | Admin panel pages |
| `src/app/components/app-shell/brand.config.ts` | Shop name, taglines, CEO note: change the brand here |
| `Backend/routes/` | API routes |
| `Backend/lib/` | Order rules, stock, finance numbers |
| `Backend/test/` | Backend tests (stock, statuses, payments, finance) |
