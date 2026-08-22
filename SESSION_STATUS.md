# ReachX Marketplace — Session Status

**Last updated:** 2026-08-22
**Repo:** https://github.com/bjnexusai-ai/REACHX-MARKETPLACE
**Migrated from:** karunaalekya/reachx-marketplace (billing issue on old GitHub account forced migration to bjnexusai-ai org)

---

## Current State: ALL GREEN

- Backend: healthy, **84/84** `mvn test` passing
- Frontend: healthy, **36/36** `npm test` passing
- Storefront tested end-to-end in browser (product list, product detail, cart badge)
- Ports 8080 and 5173 confirmed set to Public in current codespace

---

## Environment Setup (required every time a NEW codespace is created)

Codespace port URLs and `.env` files are NOT committed to git (by design — `.gitignore`'d) and must be regenerated per-codespace.

### Backend setup
```bash
cd marketplace-springboot
cp .env.example .env
openssl rand -base64 64 | tr -d '\n'   # copy this output
```
Edit `.env` and set:
Then:
```bash
docker compose up -d
sleep 20
curl -s http://localhost:8080/api/v1/products   # sanity check
```

### Frontend setup
```bash
cd reachx-frontend
npm install
echo "VITE_API_BASE_URL=https://<CODESPACE_NAME>-8080.app.github.dev/api/v1" > .env.local
npm run dev
```

### Port visibility (resets on every codespace restart!)
```bash
gh codespace ports visibility 8080:public -c $CODESPACE_NAME
gh codespace ports visibility 5173:public -c $CODESPACE_NAME
```
If frontend shows "Failed to fetch", this is almost always the cause — verify with:
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<CODESPACE_NAME>-8080.app.github.dev/api/v1/products
```
`302` = port is Private (fix it). `200` = working.

### Get current codespace name
```bash
echo $CODESPACE_NAME
```

---

## Login Credentials

**Admin console** (`/admin`):
- Email: `admin@marketplace.local`
- Password: `ChangeMeNow123!`
- Seeded via `V2__add_admins_table.sql` migration — always present on fresh DB.

**Vendor dashboard** (`/vendor`):
- No fixed seed — created fresh each time by running `smoke_test.sh` (see below).
- Email format: `smoketest_<unix_timestamp>@test.com`
- Password: `TestPass123!`
- Check terminal scrollback for the exact email from the last smoke test run, or just re-run the script to get a fresh one.

---

## Test Data / Smoke Test

```bash
cd marketplace-springboot
bash smoke_test.sh
```
Registers a vendor, logs in, creates + publishes a product (SKU `SMOKE-001`, ₹499), places a test order. 13/17 checks are hard pass/fail; a few are informational (payment gateway 502 expected — no real Razorpay creds; dispute 400 is a known shape mismatch in the script, not a bug).

---

## Frontend Route Map (confirmed from src/App.tsx)

| Path | Access | Notes |
|---|---|---|
| `/` | Public | Storefront — product grid |
| `/product/:id` | Public | Product detail |
| `/cart` | Public | Cart |
| `/checkout` | Public | Guest checkout, Razorpay integration |
| `/track-order` | Public | Placeholder — not yet built |
| `/login` | Public | Shared login, redirects by role |
| `/vendor` | Requires role=VENDOR | Dashboard: kyc, payouts, orders, disputes, catalogue, invoices |
| `/admin` | Requires role=ADMIN | Console: kyc, disputes, vendors, payouts, tax |

Full URLs (this codespace):
- Storefront: `https://<CODESPACE_NAME>-5173.app.github.dev/`
- Vendor: `https://<CODESPACE_NAME>-5173.app.github.dev/vendor`
- Admin: `https://<CODESPACE_NAME>-5173.app.github.dev/admin`

---

## Bugs Fixed This Session (both committed and pushed)

### 1. Silent exception swallowing — `GlobalExceptionHandler.java`
**Commit:** `a31cdff`
The catch-all `@ExceptionHandler(Exception.class)` returned a generic 500 without logging the actual exception, making every unhandled error undebuggable from container logs. Added `log.error("Unhandled exception", ex)` before the response is built.

### 2. Redis cache ClassCastException on `record`-based DTOs — `RedisCacheConfig.java`
**Commit:** `480fce6`
`GET /products/{id}` intermittently 500'd (cache hit path only, not cache miss). Root cause: custom `ObjectMapper` passed to `GenericJackson2JsonRedisSerializer` had `DefaultTyping.NON_FINAL`, which **skips writing type metadata for `final` classes — and Java `record`s are implicitly final.** `ProductResponse` is a record, so cache writes had no `@class` field, and reads either cast a raw `LinkedHashMap` to `ProductResponse` (crash #1) or threw `missing type id property '@class'` (crash #2, after a partial fix). Fixed by switching to `DefaultTyping.EVERYTHING`, which always embeds type info regardless of finality.
**Lesson for future DTOs:** any Redis-cached endpoint returning a `record` type needs this. Watch for the same failure mode if new `@Cacheable` methods are added on record-returning services.

### 3. Frontend test env leak — `vite.config.ts`
**Commit:** `e55d43d`
Vitest's `test.env` block only set `VITE_RAZORPAY_KEY_ID`; `VITE_API_BASE_URL` fell through to `.env.local` (meant for `npm run dev`, not tests), which pointed at the live codespace URL. Tests mock `http://localhost:8080/...` and got a real URL instead, causing 13 failures including a Razorpay `.open()` assertion that looked unrelated but was fully downstream of this. Fixed by hardcoding `VITE_API_BASE_URL: "http://localhost:8080/api/v1"` in `vite.config.ts`'s `test.env` block, which takes precedence over `.env.local`.

---

## Known Non-Issues / Informational

- `docker-compose.yml` shows a harmless `WARN` about the obsolete `version` attribute — cosmetic, safe to ignore or strip.
- `mvn test` shows `ERROR`/`WARN` log lines from `RefundServiceTest` and `PayoutServiceTest` — these are **intentional**, testing gateway-timeout failure paths. Not real failures (confirmed: `Tests run: 84, Failures: 0, Errors: 0`).
- Backend smoke test step 11 (payment initiate) returns 502 — expected, no real Razorpay/Cashfree/PayU credentials configured (all placeholders in `.env.example`).

---

## Not Yet Done / Open Items

1. `/vendor` and `/admin` portals not yet tested in browser (routes confirmed working in code, just not click-tested).
2. `smoke_test.sh` step 16 (raise dispute) returns 400 — request body shape in the script doesn't match the real API (`raisedByEmail`, `vendorId`, `category` required but not sent). Script bug, not app bug — low priority.
3. Real payment gateway credentials (Razorpay/Cashfree/PayU/Shiprocket/SMTP) still placeholders — fine for local dev, must be set before any real deploy.
4. `spring.jpa.open-in-view` warning in logs — worth explicitly disabling later per Spring's own recommendation, not urgent.
