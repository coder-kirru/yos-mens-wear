# YOS MENS WEAR — Digital Stamp Card & Loyalty Management System

**Tagline:** STYLE THAT DEFINES YOU · **Secondary Tagline:** PREMIUM STYLE. EVERYDAY CONFIDENCE.

A production-ready digital loyalty stamp card platform built for **YOS MENS WEAR** using HTML5, CSS3, Vanilla JavaScript, Font Awesome, Node.js, Express.js, and MongoDB (Mongoose ODM).

---

## Project Structure

- `server.js` — Express + MongoDB server entrypoint (Port 3000)
- `app.js` — Express application factory with Helmet CSP, rate limiting, CSRF, sanitization, and static asset serving
- `config/` — Environment (`env.js`) and MongoDB connection (`db.js`)
- `models/` — Mongoose schemas (`Customer`, `Owner`, `StampTransaction`, `Reward`, `ShopSettings`, `AuditLog`)
- `controllers/` — Business logic for customer auth, owner auth/PIN, admin dashboard, and shop settings
- `routes/` — REST API and HTML page routes
- `middleware/` — JWT cookie RBAC (`auth.js`), NoSQL sanitization (`sanitize.js`), CSRF (`csrf.js`), rate limiters
- `services/` — PIN lockout/verification, audit logging, ID/phone validation
- `views/` — Separate HTML5 pages for Customer and Owner portals
- `public/css/` — Modular stylesheets (`tokens.css`, `home.css`, `auth.css`, `customer-dashboard.css`, `admin-common.css`, `admin-pages.css`)
- `public/js/` — Vanilla ES modules for each page
- `public/images/` — Brand crest (`yos-crest.svg`) and original store interior photo (`store.jpeg`)
- `src/assets/images/` — Official YOS MENS WEAR brand banner (`regenerated_image_1796704579556.jpg`)
- `public/videos/` — Original promotional MP4 videos (`video1.mp4`, `video2.mp4`, `video3.mp4`)
- `tests/` — Automated security and functional integration tests (`node --test`)
- `package-lock.json` & `bun.lock` — Dependency lockfiles

---

## Official Media Assets (Committed Locally)

All original store images and promotional videos are stored locally as static files (all well under GitHub's 50 MB / 100 MB file size limits, with zero temporary URLs or external media dependencies):

- `public/images/yos-crest.svg` — Official YOS MENS WEAR Crest Logo
- `public/images/store.jpeg` — Original Store Interior Photo (`/images/store.jpeg`)
- `src/assets/images/regenerated_image_1796704579556.jpg` — Official Brand Banner (`/src/assets/images/regenerated_image_1796704579556.jpg`)
- `public/videos/video1.mp4` — Main Promotional Video (`/videos/video1.mp4`, muted autoplay on dashboard)
- `public/videos/video2.mp4` — Promotional Showcase 02 (`/videos/video2.mp4`)
- `public/videos/video3.mp4` — Promotional Showcase 03 (`/videos/video3.mp4`)

---

## Installation Instructions

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure your secrets (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Start the application:
   ```bash
   npm run dev
   ```
   The server runs on `http://localhost:3000`.

---

## MongoDB Atlas Configuration

1. Create a free or dedicated cluster in **MongoDB Atlas**.
2. Create a database user and allow your server IP address in **Network Access** (`0.0.0.0/0` for dynamic cloud deployments).
3. Copy your SRV connection string and set `MONGODB_URL` in `.env`:
   ```env
   MONGODB_URL="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/yos_loyalty?retryWrites=true&w=majority"
   ```
4. If `MONGODB_URL` is left empty in local development, the app automatically starts a local embedded MongoDB instance via `mongodb-memory-server`. Set `STRICT_MONGODB=true` in production if fallback should fail closed.

---

## Environment Variables (`.env.example`)

- `PORT` — Server port (default `3000`)
- `NODE_ENV` — `development` or `production`
- `APP_URL` — Hosted application URL
- `MONGODB_URL` — MongoDB Atlas or self-hosted MongoDB URL
- `JWT_SECRET` — Strong secret for signing customer & owner JWT sessions
- `COOKIE_SECRET` — Secret for signed cookies
- `OWNER_SETUP_TOKEN` — Private token required during initial `/owner/register` setup

---

## Running Automated Tests

Run the syntax check and full integration/security test suite:

```bash
npm run lint
npm test
```

Verified scenarios:
- Direct customer registration (0/6 stamps, Indian 10-digit mobile validation, duplicate phone rejection)
- Direct customer login with case-insensitive, space-normalized Full Name + Mobile Number
- Rejection of unauthenticated and customer-initiated stamp modification attempts
- Owner setup token enforcement, Recovery Code issuance, and automatic lock of public owner registration after first owner
- Temporary default PIN (`0000`) enforcement, invalid PIN rejection, 5-attempt lockout, and password + recovery code PIN reset
- Atomic 6-stamp limit enforcement, reward unlock at 6/6, reward redemption cycle reset, and rollback on stamp removal/reset
- 7-day UTC chart alignment, UTC date range filtering, and clean `/api/auth/session` status checks
- Session invalidation of prior owner JWTs after password recovery and HTTP 200 serving of all HTML routes and local media assets

---

## Deployment Instructions

1. Set `NODE_ENV=production`, `MONGODB_URL`, `JWT_SECRET`, `COOKIE_SECRET`, and `OWNER_SETUP_TOKEN` in your hosting environment (Render, Railway, Cloud Run, or VPS behind HTTPS).
2. Run syntax checks:
   ```bash
   npm run build
   ```
3. Start the production server:
   ```bash
   npm start
   ```
4. Visit `/owner/register` once with your `OWNER_SETUP_TOKEN` to provision the primary owner account, save your generated Security Recovery Code, and update your temporary Security PIN (`0000`) in `/owner/security`.
