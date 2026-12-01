# Setup: run PITSTOP on your computer

PITSTOP has two parts:

| Part | Folder | Runs on | Made with |
|---|---|---|---|
| Shop and admin panel | project root (`src/`) | http://localhost:4200 | Angular |
| API | `Backend/` | http://localhost:3000 | Node.js, Express, MongoDB |

## 1. What you need

- **Node.js 22 or newer** (`node -v` to check)
- A **MongoDB** database: a free MongoDB Atlas cluster, or MongoDB installed on your computer
- A **Cloudinary** account with an *unsigned* upload preset (product pictures and the shop QR go there).
  The cloud name and preset are in `src/environments/environment*.ts`.

## 2. Install

From the project root:

```bash
npm install
```

```bash
cd Backend
npm install
```

## 3. Backend settings

Copy `Backend/.env.example` to `Backend/.env` and fill it in:

| Setting | What to put |
|---|---|
| `MONGO_URI` | Your MongoDB connection string |
| `JWT_SECRET` | A long random text. Example: run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_ORIGIN` | `http://localhost:4200` locally, the shop's address when hosted |
| `TRUST_PROXY` | `0` locally, `1` on Render, Railway, Heroku and similar |
| `SHOP_TIMEZONE` | `Asia/Manila` unless the shop is elsewhere. Used for "today" in Finance. |
| `JWT_EXPIRES_IN` | Optional, default `2h` |

## 4. Create the admin account

From `Backend/`:

```bash
node scripts/createAdmin.js kenz 'a-strong-password'
```

Forgot the password? `node scripts/resetAdmin.js <username> <password>` replaces all admins with one new one.

## 5. Coming from the older version? Convert your data

Older products had no stock count, and older orders had no delivery type. From `Backend/`, look first
(nothing changes):

```bash
node scripts/convertOldData.js
```

Then convert:

```bash
node scripts/convertOldData.js --apply
```

Old products get stock 1 (if they were for sale) or 0. Old orders become delivery orders with line codes
and a status history. Running it twice is safe.

## 6. Start it

In one terminal, from `Backend/`:

```bash
npm start
```

You should see `Connected to MongoDB` and `API running on http://localhost:3000`.

In a second terminal, from the project root:

```bash
npm start
```

Open http://localhost:4200. The admin panel is at http://localhost:4200/admin.

## 7. First time in the admin panel

1. **Settings**: add your meet-up locations (no locations = meet-up is switched off at checkout), upload the
   shop QR and fill in the account name and number. Press **Save settings**.
2. **Products → Add Product**: add pictures, name, size, price and how many pieces you have (stock).
3. Place a test order in the shop, then follow it in **Orders**.

## 8. Tests

Backend (starts its own throwaway MongoDB, the first run downloads it once):

```bash
cd Backend
npm test
```

Shop and admin panel:

```bash
npm test -- --watch=false
```

## 9. Putting it online

- Build the shop with `npm run build`. The files are in `dist/`.
- If the API is on another address, put it in `src/environments/environment.ts` (`apiUrl`), and put the
  shop's address in `FRONTEND_ORIGIN` in the API's settings.
- Set `TRUST_PROXY=1` on hosts that sit behind a proxy, so the rate limits see real visitor addresses.
- Payment screenshots are stored in MongoDB, not on the server's disk, so they survive restarts on hosts
  with temporary disks.

## 10. Problems

| You see | Fix |
|---|---|
| `MONGO_URI is missing` | `Backend/.env` doesn't exist or is empty. See step 3. |
| `Could not connect to MongoDB` | Wrong `MONGO_URI`, or Atlas doesn't allow your IP address (Network Access). |
| `TRUST_PROXY must be a whole number` | Set it to `0` or `1` in `Backend/.env`. |
| The shop says it can't reach the server | The API isn't running, or `apiUrl` points somewhere else. |
| Uploading a picture fails | Check the Cloudinary cloud name and that the upload preset is *unsigned*. |
| Meet-up can't be chosen at checkout | Add at least one meet-up location in admin **Settings**. |
| "Too many orders / lookups / failed attempts" | Rate limits. Wait 15 minutes, or restart the API while testing. |

More: [ORDERS-AND-PAYMENTS.md](ORDERS-AND-PAYMENTS.md) for how orders move, [FINANCE.md](FINANCE.md) for every number.
