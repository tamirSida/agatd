# AGAT&D Orders – spec (v2)

B2B ordering for AGAT&D, an importer of wine, spirits, beer and food. Business customers order from the
catalog, staff process the orders, admins run the people and the product images.

## Roles
Stored values are unchanged from v1, so both versions can share one database.

| Role | Stored as | Can |
|---|---|---|
| Admin | `admin` | Everything: onboard/edit/deactivate admins, workers and customers; see all orders; assign workers; manage images |
| Worker | `agent` | See and process the orders of the customers assigned to them; view those customers |
| Customer | `client` | Browse, save favorites, build a cart, place, track, repeat and (while pending) cancel orders |
| Visitor | – | Browse the catalog |

## Flows
1. **Onboard**: an admin fills in one form. The app creates the login with a one-time password and shows a
   ready-to-send invite (copy / WhatsApp), or emails a "set your password" link. Deactivating blocks access
   at the rules level and keeps all history.
2. **Order**: catalog → add units or whole cases → cart (delivery details prefilled) → place. The order and the
   emptied cart are written in one atomic batch.
3. **Process**: realtime queue. `pending → processing → shipped → completed`, or `cancelled`. Every change is
   appended to a history with who and when. Staff can leave a note for the customer, attach PDFs/photos
   (delivery note, invoice), export CSV and print.
4. **Track**: the customer sees the same order live, with a progress timeline, documents and their contact person.

## What changed from v1, and why
- 12 hand-written HTML pages → one role-aware app. Hebrew (RTL) first, English available, mobile first.
- v1 rules let any signed-in user write their own `users` document, i.e. make themselves admin. Closed.
- Orders are cancelled, not deleted. Staff see a warning if an order line differs from today's price list.
- Search covers name, brand, barcode, SKU, country and description, ignoring quotes; filters live in the URL.
- v1's per-customer brand limits (`allowedBrands`) were already switched off in v1's code, so v2 does not apply them.
- Products sold by variable weight are marked as such and are never offered by the case.
- The Google Sheets stay the source of truth for products, read server-side and cached for 10 minutes.

## Architecture
- **Next.js App Router** on Vercel, in `web/`. Firebase Web SDK in the browser; **Firestore rules are the
  authority**. Route handlers forward the caller's ID token to Firestore, so there is no service-account key.
- **Vercel Blob** (one private store): `products/…` served publicly through `/api/images`, and
  `orders/{id}/…` served only to people who can read that order. Existing photos ship as optimized static files.
- Pure logic lives in `lib/` with unit tests; rules have their own tests (`npm run test:rules`).

## Data (Firestore `agatd-e37c7`) – additive only
- `users/{uid}`: email, name, role, createdAt, **phone, active**
- `clients/{uid}`: email, name, agentId, likes[], cart[], lastOrder*, **phone, contactName, address, taxId**
- `orders/{id}`: v1 fields, **delivery{}, history[], staffNote, documents[]**; new status `shipped`
- **`catalog/images`**: `urls` map of product id → uploaded image
- `notifications`, `agents`: v1 only, left as they are. v2 orders don't ring v1's bell and v1 shows `shipped` as "unknown",
  so staff should move to v2 together with the customers
