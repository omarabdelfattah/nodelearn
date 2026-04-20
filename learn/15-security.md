# 15 — Security

> The stuff that keeps your app from ending up on Hacker News for the wrong reasons.

---

## What you already did right

- **Passwords hashed with bcrypt** (12 rounds)
- **Generic "invalid credentials"** message to prevent email enumeration
- **Prisma parameterized queries** — SQL injection is impossible
- **Ownership checks** returning 404 (not 403) to prevent ID enumeration
- **JWTs signed with a strong secret** (min 32 chars, validated in config)
- **`password` excluded from selects** — never leaves the server

Most tutorials skip half of this. Keep it.

---

## What's missing

### 1. `helmet` — security headers

```
npm install helmet
```

```js
const helmet = require('helmet');
app.use(helmet());
```

One line, 15 headers set: `X-Content-Type-Options`, `Strict-Transport-Security`, `X-Frame-Options`, CSP, and more. Defends against XSS, clickjacking, MIME sniffing.

---

### 2. `cors` — cross-origin rules

```
npm install cors
```

```js
const cors = require('cors');

app.use(cors({
  origin: ['https://yourapp.com', 'http://localhost:3001'],
  credentials: true,
}));
```

**Don't** use `app.use(cors())` (wildcard) in production. That lets any site call your API with cookies attached.

---

### 3. Rate limiting

```
npm install express-rate-limit
```

```js
const rateLimit = require('express-rate-limit');

const loginLimiter = rateLimit({
  windowMs: 60_000,   // 1 minute
  max: 5,             // 5 attempts per IP
  message: 'Too many login attempts',
  standardHeaders: true,
});

router.post('/login', loginLimiter, validate(loginSchema), handler);
```

For distributed deployments, use `rate-limiter-flexible` with Redis as the store — otherwise each server counts separately.

---

### 4. File uploads (the minefield)

`multer` is the common choice:

```
npm install multer
```

```js
const multer = require('multer');

const upload = multer({
  dest: './uploads',
  limits: {
    fileSize: 5 * 1024 * 1024,   // 5 MB
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png'];
    cb(null, allowed.includes(file.mimetype));
  },
});

router.post('/avatar', auth, upload.single('file'), handler);
```

**Mandatory checks:**
| Check | Why |
|---|---|
| `limits.fileSize` | prevent disk fill / memory bombs |
| `fileFilter` on mimetype | basic sanity — but mimetype is from the client, can be lied about |
| **Verify magic bytes server-side** | truly confirm file type (see `13-buffers.md`) |
| **Random filenames** | never use `req.body.filename` — path traversal city |
| **Store outside web root** | so uploads can't be executed as scripts |
| **Scan for malware** (ClamAV) | for user-facing sharing |

---

### 5. Input limits on JSON body

```js
app.use(express.json({ limit: '100kb' }));
```

Without a limit, someone can `POST` a 500MB JSON blob and OOM your server.

---

### 6. The JWT caveats

JWTs are great but:
- **Not revocable** without a blocklist (Redis set of revoked token IDs)
- **Long TTL = dangerous** on theft. Use short access tokens (15 min) + refresh tokens
- **Store in HttpOnly cookies** for browsers, not `localStorage` (XSS vulnerable)
- **Set `audience` and `issuer`** when signing, and verify them on read

Refresh token flow:
```
access token: 15 min, in HttpOnly cookie, sent on every request
refresh token: 7 days, stored in Redis, used to get a new access token
logout = delete refresh token from Redis
```

---

### 7. SQL injection — you're safe, but be vigilant

Prisma's typed client = impossible. But the moment you reach for `$queryRawUnsafe(...)` or string concatenation, you're back in danger.

**Bad:**
```js
await prisma.$queryRawUnsafe(`SELECT * FROM users WHERE email = '${email}'`);
```

**Good:**
```js
await prisma.$queryRaw`SELECT * FROM users WHERE email = ${email}`;
```

Tagged template = parameterized. Prisma handles escaping.

---

### 8. Security headers check

Deploy your app, then run:
```
https://securityheaders.com/?q=yourapp.com
```

Or `https://observatory.mozilla.org/`. Both give a graded report card. Aim for A+.

---

### 9. npm audit

```
npm audit
```

Shows known CVEs in your dependencies. Fix with `npm audit fix` (safe upgrades only). Check `package-lock.json` into git — it pins exact versions so you and prod install the same tree.

For ongoing watch, enable **Dependabot** on GitHub.

---

### 10. The OWASP top 10 mental checklist

For every new endpoint, ask:

| # | Question |
|---|---|
| 1 | Am I authenticating? |
| 2 | Am I authorizing — does this user own this resource? |
| 3 | Am I validating input shape (Zod)? |
| 4 | Am I validating input values (bounds, no injection)? |
| 5 | Am I rate limiting? |
| 6 | Am I logging access (for audit) without leaking PII? |
| 7 | Am I leaking stack traces / internal errors to the client? |
| 8 | Am I using parameterized queries? |
| 9 | Am I allowing unbounded data (uploads, JSON body, query results)? |
| 10 | Did I touch anything marked "admin" or "internal" without re-checking auth? |

Tape this to your monitor until it's instinct.

---

## The gotcha

**CORS misconfiguration is the most common security bug in JS apps.**

`origin: '*' + credentials: true` is IMPOSSIBLE (browsers block it — and rightly so), but people try it. `origin: true` echoes whatever the client sends, which is basically `*`. Always give an explicit allowlist.

---

## Real examples

1. **The LastPass breach (2022)** — a dev laptop's local env was compromised, attackers pivoted to cloud backups because nothing was rate-limited or alerted. Even a small team's backend deserves rate limits on every auth endpoint.
2. **The `event-stream` npm incident** — a legitimate package got a malicious update pushing a bitcoin stealer. `npm audit` wouldn't have caught it, but lockfiles + Dependabot alerts did. Pin your versions, review updates.
3. **Zoom's click-to-join vulnerability** — a CORS misconfig let arbitrary sites open a local Zoom server on the user's machine. Every "just trust the client origin" config is one of these away.

---

## Apply to nodelearn today (~25 min)

Harden your app with three one-liners and a limiter.

1. `npm install helmet cors express-rate-limit`
2. In `src/app.js`, **before** `express.json()`, add:
   ```js
   const helmet = require('helmet');
   const cors = require('cors');
   app.use(helmet());
   app.use(cors({
     origin: ['http://localhost:3000', 'http://localhost:5173'],
     credentials: true,
   }));
   ```
3. Also in `src/app.js`, tighten the JSON limit:
   ```js
   app.use(express.json({ limit: '100kb' }));
   ```
4. In `src/routes/auth.routes.js`, add a rate limiter on login only:
   ```js
   const rateLimit = require('express-rate-limit');
   const loginLimiter = rateLimit({
     windowMs: 60_000,
     max: 5,
     standardHeaders: true,
     message: { status: 'error', message: 'Too many login attempts, try again in a minute' },
   });
   router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
     res.json(await authService.login(req.body));
   }));
   ```
5. **Verify:**
   - `curl -I http://localhost:3000/health` → see `X-Content-Type-Options`, `Strict-Transport-Security`, etc. in the headers (helmet)
   - Loop a failing login 6 times: the 6th returns `429 Too many login attempts`
   - `npm audit` — note any high-severity findings; run `npm audit fix` if safe
6. Commit: `git commit -am "day 15: helmet, cors, rate limit"`

Four libraries, one hour, dramatically safer app. Worth it every time.

---

## Next

→ `16-deployment.md` — Docker, PM2, and getting this thing running for real
