# SATINÉ

Static site in `Satine-site/` plus a local Express server (Lab 5) in `server/`.

## Run locally

```bash
npm install
npm start
```

Requires Node.js 22.13+ (uses the built-in `node:sqlite`, no native build). The database `server/data/satine.db` is created on first start.

Open http://localhost:3000 (another port: `PORT=4000 npm start`).
Pages opened directly as files still work as before, without the server features.

## Lab 5 features

| Feature | Where |
|---|---|
| Register / login / logout | `auth.html` → `POST /api/register`, `POST /api/login`; logout button on `account.html` → `POST /api/logout`. Session token in an HttpOnly cookie `satine_sid` (7 days), passwords hashed with scrypt. Users and sessions: SQLite tables in `server/data/satine.db` (not committed). |
| Server-rendered greeting (time of day + auth state) | `index.html` — try `/?time=morning|day|evening|night` |
| Server-rendered account data (cookie/session) | `account.html` — redirects to login when logged out |
| Reviews in the database | every `products/*.html` — SQLite table `reviews`; `server/data/reviews.json` only seeds it on first run |
| GET pagination | `products/face.cream.html?page=2` |
| POST new review | review form → `POST /api/reviews` (validated, saved to the `reviews` table, then redirect back) |
