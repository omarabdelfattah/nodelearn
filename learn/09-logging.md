# 09 — Structured Logging with Pino

> `console.log` is fine in dev. In prod, you need something grep-able and fast.

---

## Why not `console.log`?

1. **Unstructured.** You can't query `WHERE level = 'error' AND userId = 'x'` on a string.
2. **Slow.** Synchronous write to stdout. Hundreds of `console.log`s per request = real overhead.
3. **No levels.** Debug, info, warn, error, fatal — `console.log` treats them all the same.
4. **No context propagation.** Adding `requestId` to every log manually = chaos.

---

## The library: Pino

Fastest Node logger. JSON output. Used by Fastify and many production apps.

```
npm install pino pino-pretty
```

---

## 30-second setup

```js
// src/logger.js
const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV === 'production'
    ? undefined  // raw JSON to stdout
    : { target: 'pino-pretty' },  // pretty colors for dev
});

module.exports = logger;
```

Use it:
```js
const logger = require('./logger');

logger.info('server starting');
logger.info({ port: 3000 }, 'listening');
logger.error({ err }, 'database connection failed');
```

Output in prod (JSON, one line per event):
```json
{"level":30,"time":1712345,"msg":"listening","port":3000}
```

Output in dev (colored):
```
[12:34:56] INFO: listening port=3000
```

Same code, different formatter. Perfect.

---

## The two-argument pattern

Pino's signature is `logger.info(obj, msg)` — **object first, string second**. Not the other way around.

```js
logger.info({ userId: 'abc', duration: 42 }, 'task created');
```

Gets you a searchable event with structured fields. In Loki/Elasticsearch/Datadog, you can then query `userId="abc"` directly.

---

## Log levels and when to use each

| Level | Use for |
|---|---|
| `trace` | Extreme verbosity, debugging loops |
| `debug` | Dev-only breadcrumbs |
| `info` | Normal events (startup, request completed, job finished) |
| `warn` | Unexpected but recoverable (retrying, fallback path taken) |
| `error` | Something broke, request failed, but server is fine |
| `fatal` | Unrecoverable, process is about to exit |

Set `LOG_LEVEL=debug` in dev, `info` in prod. Drop-down a level temporarily when investigating.

---

## Request logging (replace your current logger middleware)

```js
const pinoHttp = require('pino-http');
const logger = require('./logger');

app.use(pinoHttp({ logger }));
```

Now every request gets logged as a structured event with method, url, status, duration, and a correlation ID. No custom middleware needed.

Each request also gets `req.log` — a child logger bound to that request's ID. Use it everywhere:

```js
req.log.info({ userId: req.user.userId }, 'fetching tasks');
```

All those log lines share a `reqId` — you can trace one request across every log entry it produced. **This is the difference between prod debugging being hell or being fine.**

---

## Redacting secrets

Pino can auto-redact sensitive fields:

```js
const logger = pino({
  redact: ['password', 'token', 'req.headers.authorization', '*.creditCard'],
});
```

Now logging `{ user }` won't leak the password field. Worth setting up early.

---

## Don't log giant objects

```js
logger.info({ user, tasks }, 'loaded data');  // 10KB per log line
```

Logs are cheap but not free. Log the **important fields**, not the whole model. Use `{ userId: user.id, taskCount: tasks.length }` instead.

---

## Where logs go in prod

1. Pino writes JSON to **stdout**.
2. Your process manager (PM2, systemd, Docker) captures stdout.
3. A log shipper (Vector, Fluent Bit, Datadog Agent) forwards to storage.
4. You query in Loki, Elasticsearch, Datadog, CloudWatch, whatever.

**Never write logs directly to files from your app.** Log rotation, permissions, disk full — not your job. Let the platform handle it.

---

## Real examples

1. **Fastify (the framework)** — uses Pino as its default logger. Every request log is structured, with a correlation ID, automatically. Their benchmark dominance is partly because Pino is fast enough to not bottleneck the hot path.
2. **A Datadog dashboard filtered by `userId`** — when a customer reports "my login is broken," you paste their userId, filter logs, see every request they made, spot the exact 500, see the stack trace. Impossible with `console.log`. Trivial with structured logs + `req.log.child({ userId })`.
3. **Kubernetes + Loki** — every pod's stdout is ingested automatically; queries look like `{app="api"} |= "error" | json | duration > 1s`. Your app does nothing special; it just writes JSON to stdout. This is why Pino → stdout → done is the whole story in modern infra.

---

## The gotcha

Async operations + errors:
```js
try { ... } catch (err) {
  logger.error(err, 'failed');  // WRONG — err becomes the msg
}

logger.error({ err }, 'failed'); // RIGHT — err is a structured field
```

Second form lets Pino serialize the stack trace, cause chain, and custom properties. Always use the object-first shape.

---

## Apply to nodelearn today (~25 min)

Replace the hand-rolled logger with Pino + request correlation.

1. `npm install pino pino-pretty pino-http`
2. Create `src/logger.js`:
   ```js
   const pino = require('pino');
   const config = require('./config');

   module.exports = pino({
     level: config.LOG_LEVEL,   // from day 08
     transport: config.NODE_ENV === 'production'
       ? undefined
       : { target: 'pino-pretty' },
     redact: ['req.headers.authorization', '*.password', '*.token'],
   });
   ```
3. Replace the body of `src/middleware/logger.js` with:
   ```js
   const pinoHttp = require('pino-http');
   const logger = require('../logger');
   module.exports = pinoHttp({ logger });
   ```
4. In `src/middleware/error-handler.js`, swap `console.error(...)` for:
   ```js
   (req.log || require('../logger')).error({ err }, 'request failed');
   ```
5. **Verify:**
   - `npm run dev` → see colorized pretty output
   - Each request gets a `reqId` field — all its log lines share it
   - `NODE_ENV=production npm run dev` → raw JSON, one line per event
6. Commit: `git commit -am "day 09: pino"`

Every future debugging session in prod will thank you for this one day.

---

## Next

→ `10-modules.md` — CJS vs ESM, the `require` vs `import` battle
