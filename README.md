# Knalet Gutter Estimator

A field-first, bilingual gutter estimating PWA. Knalet combines customer intake, orthogonal roof measurements, automatic material takeoff, pricing, scheduling, signatures, PDF proposals, and backup/recovery in one self-hosted workspace.

The visual identity and copy are original. The application reproduces the requested workflows without copying the reference site's branding or assets.

## What is included

- English/Spanish responsive PWA for desktop, tablet, and phone.
- Single-owner setup and login with Argon2 password hashing and `HttpOnly` sessions.
- Dashboard, seven-day schedule, estimate search, status filters, and lifecycle states.
- Rectangle, L, and stepped templates plus click-to-draw orthogonal outlines with grid snapping, segment selection, on-segment downspouts, undo, perimeter and area.
- Configurable catalog rules, automatic takeoff, overrides, extra charges, discount, tax, deposit, and immutable catalog snapshots.
- Customer-facing notes and terms, handwritten approval, bilingual branded PDF, download, and Web Share.
- PostgreSQL persistence, revision history, optimistic conflict detection, IndexedDB cache/offline mutation queue, JSON export/import, and daily database backups.

## How the estimate is calculated

- A new estimate starts at $0. Select gutter sides on the guide or choose a template to activate its entire outline. The diagram is schematic. Enter the measured lengths in feet. Downspouts start at 10 ft and can be edited individually.
- A change of direction between two connected active sides adds one corner. Each exposed end adds one end cap. A closed loop needs no end caps. Only downspouts on active sides count. Undo restores removed sides and their downspouts.
- For each connected run, the app divides the combined length by the catalog hanger spacing and rounds up. The sealant allowance is one tube per six corners or end caps, rounded up. These are estimating rules and can be overridden on the materials screen.
- Changing a unit price keeps the quantity linked to the drawing. Overriding a quantity keeps it fixed even when the drawing changes. The reset button restores the calculated quantity and catalog price for that line. Existing estimates keep their saved materials until edited.
- Each line rounds to cents before summing. Additional charges enter the subtotal. The discount is a dollar amount capped at the subtotal. Tax applies after the discount, and the deposit is a percentage of the final total.

## Local development

Requirements: Node.js 22+ and npm. PostgreSQL is optional locally; without `DATABASE_URL`, the API intentionally uses an in-memory repository so the complete UI can be evaluated immediately.

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. On the first visit, create the owner account. If `SETUP_TOKEN` is defined, enter its value during setup. The Vite development server proxies `/api` to port 3001.

Useful checks:

```bash
npm run typecheck
npm test
npm run build
```

For a production-like local run after building:

```bash
npm run build
npm start
```

The resulting server listens on `http://localhost:3001` and serves both the API and built web application.

## Linux deployment with Docker Compose

Create `.env` beside `compose.yaml`:

```dotenv
DOMAIN=estimates.example.com
POSTGRES_USER=knalet
POSTGRES_DB=knalet
POSTGRES_PASSWORD=use-a-long-random-password
SESSION_SECRET=use-at-least-32-random-characters
SETUP_TOKEN=one-time-first-run-token
BACKUP_RETENTION_DAYS=14
```

If you already have a PostgreSQL volume, set `POSTGRES_USER` and `POSTGRES_DB` to the original role and database names before updating. Changing these variables does not rename an existing database.

Point the domain's DNS at the server, allow inbound ports 80 and 443, then run:

```bash
docker compose up -d --build
docker compose ps
```

Caddy obtains and renews HTTPS certificates. The app migrates the database at startup. Each customer deployment should have its own directory, `.env`, volumes, domain, and credentials.

Update safely with:

```bash
docker compose build --pull app
docker compose up -d
```

## Backup and restore

The `backup` service writes one PostgreSQL custom-format dump each day under `./backups` and prunes files older than the configured retention. To restore a dump, stop the app, replace the database, and use `pg_restore`:

```bash
docker compose stop app backup
docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" --if-exists "$POSTGRES_DB"'
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backups/knalet-YYYYMMDDTHHMMSSZ.dump
docker compose start app backup
```

For portable, operator-friendly backups, Settings also exports all quotes and configuration as JSON and validates JSON before restore.

## Operational notes

- PostgreSQL is the production source of truth. IndexedDB is a device cache and offline outbox.
- Offline edits are replayed with base versions. Conflicts return HTTP 409 and are never silently overwritten.
- Signed/saved estimates retain their material pricing and catalog snapshot. Marking an estimate completed locks deletion; copy it into a new estimate for later revisions.
- PDF email/SMS delivery and payments are intentionally out of scope. PDFs can be downloaded or shared through the device's native share sheet.
- Settings accepts a PNG/JPEG company logo up to 2 MB; it is stored with company settings and rendered in the application and proposal PDF.
