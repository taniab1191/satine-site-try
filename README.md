# SATINÉ

Static site in `Satine-site/` plus a local Express server (Lab 5) in `server/`.

## Run locally

```bash
npm install
npm start
```

Open http://localhost:3000 (another port: `PORT=4000 npm start`).
Pages opened directly as files still work as before, without the server features.

## Lab 5 features

| Feature | Where |
|---|---|
| Register / login / logout | `auth.html` → `POST /api/register`, `POST /api/login`; logout button on `account.html` → `POST /api/logout`. Session token in an HttpOnly cookie `satine_sid` (7 days), passwords hashed with scrypt. Users: `server/data/users.json`, sessions: `server/data/sessions.json` (not committed). |
| Server-rendered greeting (time of day + auth state) | `index.html` — try `/?time=morning|day|evening|night` |
| Server-rendered account data (cookie/session) | `account.html` — redirects to login when logged out |
| Reviews stored in a file | `products/face.cream.html` — read from `server/data/reviews.json` |
| GET pagination | `products/face.cream.html?page=2` |
| POST new review | review form → `POST /api/reviews` (validated, saved to `reviews.json`, then redirect back) |
