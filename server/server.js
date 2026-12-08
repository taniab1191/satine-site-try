/* SATINÉ — Лабораторна робота №5: локальний сервер (Express)
 * - реєстрація / вхід / вихід (сесія в HttpOnly-cookie, паролі — scrypt);
 * - серверна вставка контенту в index.html, account.html, products/face.cream.html;
 * - відгуки зберігаються у файлі server/data/reviews.json (GET-пагінація, POST-додавання).
 */
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const SITE_DIR = path.join(__dirname, '..', 'Satine-site');
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const COOKIE_NAME = 'satine_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REVIEWS_PER_PAGE = 3;

/* ---------- Файлове сховище ---------- */
function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

/* ---------- Допоміжні функції ---------- */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach(function (part) {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    const key = part.slice(0, idx).trim();
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch (e) {
      out[key] = part.slice(idx + 1).trim();
    }
  });
  return out;
}

/* ---------- Паролі: scrypt + випадкова сіль, формат "salt:hash" (hex) ---------- */
const SCRYPT_KEYLEN = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return salt + ':' + hash;
}

const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = crypto.randomBytes(SCRYPT_KEYLEN).toString('hex');

function verifyScrypt(password, salt, hashHex) {
  if (!salt || !/^[0-9a-f]+$/i.test(hashHex || '')) return false;
  const stored = Buffer.from(hashHex, 'hex');
  const attempt = crypto.scryptSync(password, salt, stored.length || SCRYPT_KEYLEN);
  return attempt.length === stored.length && crypto.timingSafeEqual(attempt, stored);
}

// Порівняння рядків за сталий час (для старих паролів у відкритому вигляді)
function safeEqualStrings(a, b) {
  const da = crypto.createHash('sha256').update(String(a)).digest();
  const db = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(da, db);
}

// Повертає { ok, legacy }: legacy = true, якщо запис треба перевести у формат "salt:hash"
function checkPassword(password, user) {
  if (typeof user.passwordHash === 'string' && user.passwordHash.includes(':')) {
    const parts = user.passwordHash.split(':');
    return { ok: verifyScrypt(password, parts[0], parts[1]), legacy: false };
  }
  if (user.salt && user.hash) {
    // Попередній формат цього сервера: окремі поля salt і hash
    return { ok: verifyScrypt(password, user.salt, user.hash), legacy: true };
  }
  if (typeof user.password === 'string') {
    // Старий тестовий користувач з паролем у відкритому вигляді
    return { ok: safeEqualStrings(password, user.password), legacy: true };
  }
  return { ok: false, legacy: false };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const digitsOf = (s) => String(s || '').replace(/\D/g, '');
// Телефон порівнюємо за останніми 10 цифрами: 0951112233 == +380951112233
const phoneKey = (s) => digitsOf(s).slice(-10);

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, phone: user.phone, createdAt: user.createdAt };
}

/* ---------- Сесії ---------- */
function createSession(res, userId) {
  const sessions = readJson(SESSIONS_FILE, {});
  const now = Date.now();
  Object.keys(sessions).forEach(function (t) {
    if (sessions[t].expires < now) delete sessions[t];
  });
  const token = crypto.randomBytes(32).toString('hex');
  sessions[token] = { userId: userId, expires: now + SESSION_TTL_MS };
  writeJson(SESSIONS_FILE, sessions);
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', maxAge: SESSION_TTL_MS, path: '/' });
}

function currentUser(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token) return null;
  const session = readJson(SESSIONS_FILE, {})[token];
  if (!session || session.expires < Date.now()) return null;
  return readJson(USERS_FILE, []).find((u) => u.id === session.userId) || null;
}

function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) {
    const sessions = readJson(SESSIONS_FILE, {});
    delete sessions[token];
    writeJson(SESSIONS_FILE, sessions);
  }
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

/* ---------- Серверний рендер фрагментів ---------- */
function kyivHour() {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/Kyiv' }).format(new Date()));
}

function timeOfDay(req) {
  // ?time=morning|day|evening|night — щоб перевірити всі варіанти без очікування
  const forced = String(req.query.time || '');
  if (['morning', 'day', 'evening', 'night'].includes(forced)) return forced;
  const h = kyivHour();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'day';
  if (h >= 18 && h < 23) return 'evening';
  return 'night';
}

const GREETINGS = {
  morning: { hello: 'Доброго ранку', tip: 'Ранковий ритуал: очищення, тонер та легкий зволожувальний крем.' },
  day: { hello: 'Доброго дня', tip: 'Вдень не забувайте про SPF і зволоження шкіри.' },
  evening: { hello: 'Доброго вечора', tip: 'Вечірній догляд: ретельне очищення та живильна маска.' },
  night: { hello: 'Доброї ночі', tip: 'Нічний режим: шкіра відновлюється — саме час для нічної маски.' }
};

function renderGreeting(req, user) {
  const period = timeOfDay(req);
  const g = GREETINGS[period];
  const who = user ? ', ' + escapeHtml(user.name) : '';
  const action = user
    ? '<a class="ssr-link" href="account.html">Перейти до кабінету</a>'
    : '<a class="ssr-link" href="auth.html#register">Зареєструйтеся</a>, щоб отримати персональні поради.';
  return (
    '<section class="ssr-greeting ssr-' + period + '" aria-live="polite">' +
    '<div class="container">' +
    '<p class="ssr-greeting-title">' + g.hello + who + '!</p>' +
    '<p class="ssr-greeting-text">' + g.tip + ' ' + action + '</p>' +
    '</div></section>'
  );
}

function renderAccountSummary(user) {
  const since = new Date(user.createdAt).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' });
  return (
    '<div class="client-summary-box">' +
    '<p class="client-summary-line"><strong>Клієнт:</strong> ' + escapeHtml(user.name) + '</p>' +
    '<p class="client-summary-line"><strong>Телефон:</strong> ' + escapeHtml(user.phone) + '</p>' +
    '<p class="client-summary-line"><strong>Email:</strong> ' + escapeHtml(user.email) + '</p>' +
    '<p class="client-summary-line"><strong>З нами з:</strong> ' + escapeHtml(since) + '</p>' +
    '</div>'
  );
}

function stars(n) {
  return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
}

/* ---------- Рейтинг товарів з reviews.json ---------- */
function ratingStats() {
  const stats = {};
  readJson(REVIEWS_FILE, []).forEach(function (r) {
    const rating = Number(r.rating);
    if (!r.product || !(rating >= 1 && rating <= 5)) return;
    const s = stats[r.product] || (stats[r.product] = { count: 0, sum: 0 });
    s.count += 1;
    s.sum += rating;
  });
  return stats;
}

function ratingFor(stats, slug) {
  const s = stats[slug];
  if (!s) return { count: 0, avg: 0 };
  return { count: s.count, avg: Math.round((s.sum / s.count) * 10) / 10 };
}

function reviewsWord(n) {
  const d10 = n % 10, d100 = n % 100;
  if (d10 === 1 && d100 !== 11) return 'відгук';
  if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14)) return 'відгуки';
  return 'відгуків';
}

function ratingLabel(r) {
  return r.count
    ? 'Рейтинг ' + r.avg + ' з 5, ' + r.count + ' ' + reviewsWord(r.count)
    : 'Ще немає відгуків';
}

// Блок рейтингу на картці товару (той самий формат, що і в статичному HTML)
function renderCardRating(r) {
  return (
    '<div class="product-rating" aria-label="' + ratingLabel(r) + '">' +
    '<span class="stars" aria-hidden="true">' + stars(Math.round(r.avg)) + '</span>\n' +
    '              <span class="rating-count">(' + r.count + ')</span>' +
    '</div>'
  );
}

// Замінює статичний рейтинг на всіх картках .product-card сторінки
function applyCardRatings(html, stats) {
  return html.replace(/<article class="product-card[\s\S]*?<\/article>/g, function (card) {
    const m = card.match(/products\/([a-z0-9.-]+)\.html/i);
    if (!m) return card;
    const r = ratingFor(stats, m[1]);
    return card.replace(/<div class="product-rating"[\s\S]*?<\/div>/, () => renderCardRating(r));
  });
}

// Підсумок рейтингу під назвою на сторінці продукту
function renderRatingSummary(r) {
  const text = r.count
    ? r.avg.toFixed(1) + ' · ' + r.count + ' ' + reviewsWord(r.count)
    : 'Ще немає відгуків — залиште перший';
  return (
    '<a class="product-rating-summary" href="#reviews" aria-label="' + ratingLabel(r) + '">' +
    '<span class="ssr-stars" aria-hidden="true">' + stars(Math.round(r.avg)) + '</span> ' +
    '<span class="product-rating-text">' + text + '</span></a>'
  );
}

function renderReviews(req, product, user) {
  const all = readJson(REVIEWS_FILE, [])
    .filter((r) => r.product === product)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const pages = Math.max(1, Math.ceil(all.length / REVIEWS_PER_PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
  const slice = all.slice((page - 1) * REVIEWS_PER_PAGE, page * REVIEWS_PER_PAGE);

  const items = slice.length
    ? slice.map(function (r) {
        const date = new Date(r.date).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' });
        return (
          '<li class="ssr-review">' +
          '<p class="ssr-review-head"><strong>' + escapeHtml(r.name) + '</strong> ' +
          '<span class="ssr-stars" aria-label="Оцінка ' + r.rating + ' з 5">' + stars(r.rating) + '</span> ' +
          '<time datetime="' + escapeHtml(r.date) + '">' + date + '</time></p>' +
          '<p class="ssr-review-text">' + escapeHtml(r.text) + '</p></li>'
        );
      }).join('')
    : '<li class="ssr-review">Відгуків ще немає — будьте першими!</li>';

  // Пагінація: звичайні GET-посилання ?page=N, сторінку рендерить сервер
  let nav = '';
  if (pages > 1) {
    nav = '<nav class="ssr-pages" aria-label="Сторінки відгуків">';
    for (let i = 1; i <= pages; i++) {
      nav += i === page
        ? '<span class="ssr-page is-current" aria-current="page">' + i + '</span>'
        : '<a class="ssr-page" href="?page=' + i + '#reviews">' + i + '</a>';
    }
    nav += '</nav>';
  }

  const errors = { name: 'Вкажіть ім’я (2–40 символів).', text: 'Відгук має містити 5–500 символів.', rating: 'Оберіть оцінку від 1 до 5.' };
  const status = req.query.error && errors[req.query.error]
    ? '<p class="ssr-form-status is-error" role="alert">' + errors[req.query.error] + '</p>'
    : req.query.added ? '<p class="ssr-form-status is-success" role="status">Дякуємо! Відгук додано.</p>' : '';

  // Інтерактивні зірки 1–5: радіокнопки у зворотному порядку + CSS (працює і без JS)
  const starInputs = [5, 4, 3, 2, 1].map(function (n) {
    const id = 'rate-' + n;
    return '<input type="radio" id="' + id + '" name="rating" value="' + n + '"' + (n === 5 ? ' checked' : '') + ' />' +
      '<label for="' + id + '" title="' + n + ' з 5">★<span class="visually-hidden">' + n + ' з 5</span></label>';
  }).join('');

  return (
    '<section id="reviews" class="ssr-reviews" aria-labelledby="reviews-title">' +
    '<h2 id="reviews-title" class="ssr-reviews-title">Відгуки (' + all.length + ')</h2>' +
    '<ul class="ssr-review-list">' + items + '</ul>' + nav +
    '<form class="ssr-review-form" action="/api/reviews" method="post">' +
    '<input type="hidden" name="product" value="' + escapeHtml(product) + '" />' +
    status +
    '<label class="ssr-label">Ім’я <input name="name" class="ssr-input" required minlength="2" maxlength="40" value="' + escapeHtml(user ? user.name : '') + '" /></label>' +
    '<fieldset class="ssr-star-input"><legend class="ssr-label">Оцінка</legend>' +
    '<div class="ssr-star-row">' + starInputs + '</div></fieldset>' +
    '<label class="ssr-label">Відгук <textarea name="text" class="ssr-input" rows="3" required minlength="5" maxlength="500"></textarea></label>' +
    '<button type="submit" class="ssr-btn">Надіслати відгук</button>' +
    '</form></section>'
  );
}

function sendPage(res, file, transform) {
  fs.readFile(path.join(SITE_DIR, file), 'utf8', function (err, html) {
    if (err) return res.status(404).send('Not found');
    html = html.replace('</head>', '  <link rel="stylesheet" href="/css/server.css" />\n</head>');
    res.set('Cache-Control', 'no-store');
    // Рейтинги на картках рахуються з reviews.json при кожному запиті
    res.type('html').send(applyCardRatings(transform(html), ratingStats()));
  });
}

/* ---------- Застосунок ---------- */
const app = express();
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));

// API: реєстрація
app.post('/api/register', function (req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '');

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Вкажіть коректний Email.' });
  if (name.length < 2 || name.length > 40) return res.status(400).json({ error: 'Введіть ім’я (2–40 символів).' });
  const d = digitsOf(phone);
  if (d.length < 10 || d.length > 13) return res.status(400).json({ error: 'Вкажіть коректний номер телефону.' });
  if (password.length < 8) return res.status(400).json({ error: 'Пароль має містити щонайменше 8 символів.' });

  const users = readJson(USERS_FILE, []);
  if (users.some((u) => u.email === email)) return res.status(409).json({ error: 'Користувач з таким Email вже існує.' });
  if (users.some((u) => phoneKey(u.phone) === phoneKey(d))) return res.status(409).json({ error: 'Цей номер телефону вже зареєстровано.' });

  const user = { id: crypto.randomUUID(), email, name, phone, passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
  users.push(user);
  writeJson(USERS_FILE, users);
  createSession(res, user.id);
  res.status(201).json({ ok: true, user: publicUser(user) });
});

// API: вхід за email або телефоном
app.post('/api/login', function (req, res) {
  const contact = String(req.body.contact || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!contact || !password) return res.status(400).json({ error: 'Введіть контакт і пароль.' });

  const d = digitsOf(contact);
  const users = readJson(USERS_FILE, []);
  const user = users.find(function (u) {
    return String(u.email || '').toLowerCase() === contact ||
      (!contact.includes('@') && d.length >= 10 && phoneKey(u.phone) === phoneKey(d));
  });
  // Якщо користувача немає, все одно рахуємо scrypt, щоб час відповіді не видавав, чи існує акаунт
  const check = user ? checkPassword(password, user) : { ok: verifyScrypt(password, DUMMY_SALT, DUMMY_HASH) && false };
  if (!check.ok) return res.status(401).json({ error: 'Невірний логін або пароль.' });

  // Міграція: після успішного входу зберігаємо пароль лише як "salt:hash"
  if (check.legacy) {
    user.passwordHash = hashPassword(password);
    delete user.password;
    delete user.salt;
    delete user.hash;
    writeJson(USERS_FILE, users);
  }

  createSession(res, user.id);
  res.json({ ok: true, user: publicUser(user) });
});

// API: вихід (працює і з fetch, і зі звичайної HTML-форми)
app.post('/api/logout', function (req, res) {
  destroySession(req, res);
  if (req.is('json')) return res.json({ ok: true });
  res.redirect(303, '/auth.html');
});

app.get('/api/me', function (req, res) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Не авторизовано.' });
  res.json({ user: publicUser(user) });
});

// POST: новий відгук → записується у reviews.json, далі redirect (PRG)
app.post('/api/reviews', function (req, res) {
  const product = String(req.body.product || '');
  if (!/^[a-z0-9.-]+$/i.test(product) || !fs.existsSync(path.join(SITE_DIR, 'products', product + '.html'))) {
    return res.status(400).send('Невідомий продукт.');
  }
  const back = '/products/' + product + '.html';
  const name = String(req.body.name || '').trim();
  const text = String(req.body.text || '').trim();
  const rating = parseInt(req.body.rating, 10);

  if (name.length < 2 || name.length > 40) return res.redirect(303, back + '?error=name#reviews');
  if (!(rating >= 1 && rating <= 5)) return res.redirect(303, back + '?error=rating#reviews');
  if (text.length < 5 || text.length > 500) return res.redirect(303, back + '?error=text#reviews');

  const reviews = readJson(REVIEWS_FILE, []);
  reviews.push({ id: crypto.randomUUID(), product, name, rating, text, date: new Date().toISOString() });
  writeJson(REVIEWS_FILE, reviews);
  res.redirect(303, back + '?added=1#reviews');
});

// Сторінки з серверною вставкою контенту
app.get(['/', '/index.html'], function (req, res) {
  const user = currentUser(req);
  sendPage(res, 'index.html', (html) => html.replace('<!--SSR:greeting-->', () => renderGreeting(req, user)));
});

app.get('/account.html', function (req, res) {
  const user = currentUser(req);
  if (!user) return res.redirect(302, '/auth.html#login');
  sendPage(res, 'account.html', (html) =>
    html
      .replace(/<!--SSR:account-start-->[\s\S]*?<!--SSR:account-end-->/, () => renderAccountSummary(user))
      .replace('<!--SSR:logout-->',
        '<form class="ssr-logout-form" action="/api/logout" method="post">' +
        '<button type="submit" class="ssr-btn">Вийти з акаунту</button></form>'));
});

app.get('/products/:slug.html', function (req, res, next) {
  const slug = req.params.slug;
  const file = path.join('products', slug + '.html');
  if (!/^[a-z0-9.-]+$/i.test(slug) || !fs.existsSync(path.join(SITE_DIR, file))) return next();
  const user = currentUser(req);
  const rating = ratingFor(ratingStats(), slug);
  sendPage(res, file, (html) => html
    .replace('<!--SSR:rating-->', () => renderRatingSummary(rating))
    .replace('<!--SSR:reviews-->', () => renderReviews(req, slug, user)));
});

// Сторінки каталогу: статичний HTML + актуальні рейтинги карток
app.get(/^\/catalog\/[a-z0-9/-]+\.html$/i, function (req, res, next) {
  const file = path.normalize(req.path.slice(1));
  if (!file.startsWith('catalog' + path.sep) || !fs.existsSync(path.join(SITE_DIR, file))) return next();
  sendPage(res, file, (html) => html);
});

// Решта файлів сайту — статично
app.use(express.static(SITE_DIR));

app.listen(PORT, function () {
  console.log('SATINÉ server: http://localhost:' + PORT);
});
