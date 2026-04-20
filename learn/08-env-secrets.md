# 08 — Env & Secrets

> You already have `config.js` with Zod validation. This file is everything else about env handling.

---

## The 12-factor rule

**Config that differs between environments goes in env vars. Code does not.**

Same binary, same Docker image, same commit — deployed to dev/staging/prod with only env vars changing. If you ever find yourself with `if (process.env.NODE_ENV === 'prod') { ... }` branching big logic, you've already lost.

---

## The files

| File | Purpose | Committed? |
|---|---|---|
| `.env.example` | template with fake values, documents all required vars | **yes** |
| `.env` | your local dev values | **never** |
| `.env.test` | test-specific overrides | never |
| `.env.production` | real prod values | **never, never, never** |

Your `.gitignore` must have:
```
.env
.env.*
!.env.example
```

The `!` re-allows the example file.

---

## `node --env-file=.env` (Node 20+, built-in)

You don't need the `dotenv` package anymore for simple cases:

```
node --env-file=.env src/server.js
```

Or in `package.json`:
```json
"scripts": {
  "dev": "node --watch --env-file=.env src/server.js"
}
```

Loads `.env` into `process.env` before your code runs. No library. No import.

For layered envs (`.env.local` overrides `.env`), `dotenv` + `dotenv-expand` is still useful.

---

## Validate on startup — you already do this

Your `src/config.js` uses Zod. This is correct and rare. Most codebases just do `process.env.FOO` everywhere and crash at 3am when `FOO` is undefined. Yours crashes at startup if anything is missing. **Keep this pattern forever.**

---

## Secrets (the stuff you really shouldn't lose)

`.env` files are fine for dev. In **production**, secrets should come from:

| Platform | Secret store |
|---|---|
| AWS | Secrets Manager or Parameter Store |
| GCP | Secret Manager |
| Fly.io / Railway / Render | platform env var UI (encrypted at rest) |
| Kubernetes | Secrets (base64, not encrypted unless you add KMS) |
| Self-hosted | HashiCorp Vault, Doppler, SOPS + age |

**Never** commit real secrets to git. If you do, assume they're compromised, rotate them immediately, and use `git filter-repo` to scrub history.

---

## `.gitleaks` / `git-secrets` — the safety net

Install a pre-commit hook that scans for accidental secret commits:

```
npx gitleaks protect --staged
```

Adds ~1 second to every commit. Saves you from the worst-case scenario.

---

## The secret rotation rule

**Design for secrets to change.** If rotating your DB password requires a deploy, you've coupled them. Use secret managers that inject values on startup, so rotation = restart, not redeploy.

---

## Common mistakes

1. **Logging secrets.** `console.log(config)` dumps your DB password into log aggregation services. Redact in `config.js`:
   ```js
   config.toString = () => '[config]';  // or filter keys
   ```
2. **Secrets in error messages.** A Postgres error like `FATAL: password authentication failed for user "admin"` in your error handler → leaked via API responses. Your current error handler (`isOperational`) already protects against this. Good.
3. **Secrets in frontend builds.** Vite/Next pack `process.env` into the bundle. Only `NEXT_PUBLIC_*` or `VITE_*` should ever be in frontend code.
4. **Over-sharing in CI.** GitHub Actions secrets are scoped per repo. Don't share your prod key with PR builds — use environments with approvals.

---

## The safe config object pattern (you already do this)

```js
// config.js
const schema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid env:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = Object.freeze(parsed.data);
```

Notice: `Object.freeze`. Runtime mutation of config is a nightmare to debug. Freeze it.

---

## Real examples

1. **Netflix's "Archaius"** — a whole config service that pushes changes to live app instances without a restart. Extreme case. You don't need this, but it exists because every team eventually wants it.
2. **Vercel + Fly.io env var UIs** — every modern PaaS has a web form for secrets. Inject at boot. Rotate by updating the form and redeploying. Zero git history exposure.
3. **The "leaked AWS key on GitHub" story** — every week, someone commits `.env` by accident. Bots scan public repos in ~30 seconds, then spin up crypto miners on your AWS account. This is why `.env` is in `.gitignore` and `gitleaks` is in pre-commit.

---

## Apply to nodelearn today (~20 min)

Make your config stricter and add a new knob.

1. Open `src/config.js`. Add `LOG_LEVEL` to the Zod schema:
   ```js
   LOG_LEVEL: z.enum(['trace','debug','info','warn','error']).default('info'),
   ```
2. Add `LOG_LEVEL=info` to `.env.example`.
3. Open `src/middleware/logger.js`. Make it respect the level:
   ```js
   const config = require('../config');
   const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50 };
   const minLevel = LEVELS[config.LOG_LEVEL];

   module.exports = function logger(req, res, next) {
     if (minLevel > LEVELS.info) return next();   // silent below info
     // ... existing logger body
     next();
   };
   ```
4. **Verify the fail-fast:**
   - Temporarily delete `JWT_SECRET` from `.env` → `npm run dev` should crash with a clear Zod error at startup. **This is the feature, not a bug.** Put `JWT_SECRET` back.
   - Set `LOG_LEVEL=bogus` → same crash, clear error.
   - Set `LOG_LEVEL=error` → hit `/health` and see no log line (only real errors log).
5. Commit: `git commit -am "day 08: LOG_LEVEL + strict config"`

Your config is now provably bulletproof. Every future env var you add goes through the same gate.

---

## Next

→ `09-logging.md` — structured logging with pino
