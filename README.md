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

## Lab 6 — REST API + AJAX

| Endpoint | Response |
|---|---|
| `GET /api/reviews?product=face.cream&page=1&limit=3` | JSON: `reviews`, `pagination` (`page`, `limit`, `total`, `pages`, `hasMore`), `rating` (`average`, `count`) |
| `POST /api/reviews` (JSON body) | `201` JSON: new `review`, updated `rating`, `html`; `400` `{ error, field }`. HTML form posts still redirect (PRG). |
| `GET /api/reviews/fragment?product=face.cream&page=2` | `text/html` list items; headers `X-Has-More`, `X-Total-Count`, `X-Page`, `X-Rating-Average` |
| `GET /api/favorites` | JSON `{ favorites }` for the logged-in user (`401` for guests) |
| `POST /api/favorites` `{ action: add\|remove\|toggle, url, title, price, img }` | JSON `{ url, active, favorites }` |

Product pages load `js/reviews.js` ("Показати ще відгуки" + review form via `fetch`, updating the count and rating without reload).
`js/favorites.js` syncs the ♡ list with `/api/favorites` after login; guests keep using localStorage.
