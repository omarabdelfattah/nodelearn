# 17 — Observability

> Logs, metrics, traces. The three pillars of knowing what your app is doing.

---

## The three pillars (one-liner each)

| Pillar | Answers | Example |
|---|---|---|
| **Logs** | "what happened?" | `{level: 'error', msg: 'DB timeout', userId: 'x'}` |
| **Metrics** | "how often? how fast? how much?" | `http_requests_total{route="/tasks",status=200} 12345` |
| **Traces** | "where did this one request spend its time?" | `auth middleware 4ms → service 120ms → db query 115ms` |

You need all three. Logs tell you the story, metrics tell you the shape, traces tell you the hot path.

---

## Logs (covered in `09-logging.md`)

Pino → stdout → log shipper → queryable backend (Loki, Elasticsearch, Datadog).

**Rules:**
1. Structured (JSON), never string-formatted
2. One `requestId` per request, propagated to every log the request produces
3. Redact secrets
4. Don't log PII beyond what's needed

---

## Metrics — the core four

Called the "USE + RED" method. For every service, track:

| Name | Meaning |
|---|---|
| **Rate** | requests per second |
| **Errors** | error rate (% or count) |
| **Duration** | response time (p50, p95, p99) |
| **Saturation** | resource usage (CPU, memory, queue depth) |

Prometheus is the de facto standard. `prom-client` is the Node library:

```
npm install prom-client
```

```js
// src/metrics.js
const client = require('prom-client');

client.collectDefaultMetrics();  // CPU, memory, event loop lag

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.3, 1, 3, 10],
});

module.exports = { client, httpDuration };
```

Hook it into your logger middleware:

```js
app.use((req, res, next) => {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    end({ method: req.method, route: req.route?.path || 'unknown', status: res.statusCode });
  });
  next();
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});
```

Now Prometheus can scrape `/metrics`. You get:
- Request rate per route
- p50/p95/p99 latency
- Error rate
- Event loop lag (Node's health heartbeat)
- RAM/CPU per process

Grafana on top for dashboards.

---

## Traces — OpenTelemetry

Tracing shows you **one request's journey** across middleware, services, and DB calls. Invaluable when a request is slow and you don't know why.

```
npm install @opentelemetry/api @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node
```

```js
// src/tracing.js — require THIS at the very top of server.js
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');

const sdk = new NodeSDK({
  serviceName: 'nodelearn',
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();
```

Auto-instrumentations patch Express, Prisma, `fetch`, Redis — all automatically. You don't write spans; they appear.

Export traces to Jaeger / Tempo / Datadog / Honeycomb with an exporter config. Each backend has a slightly different setup.

---

## Health checks — the two kinds

**Liveness:** "is this process alive?" — if no, kill and restart it. Should be fast and never touch external deps.

```js
app.get('/livez', (req, res) => res.json({ status: 'alive' }));
```

**Readiness:** "can this process serve traffic?" — if no, pull it out of the load balancer but don't kill it. Checks DB, Redis, external deps.

```js
app.get('/readyz', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    res.json({ status: 'ready' });
  } catch (err) {
    res.status(503).json({ status: 'not ready' });
  }
});
```

Kubernetes, Fly.io, and most PaaS distinguish these two. Giving the load balancer the wrong one = cascading restarts during a DB blip.

---

## Error tracking — Sentry

Logs show you errors after the fact. Sentry groups identical errors, shows stack traces, tracks error rate over time, alerts you before users complain.

```
npm install @sentry/node
```

```js
const Sentry = require('@sentry/node');
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0.1,   // sample 10% of transactions for perf data
});

// wire in the error handler — BEFORE your custom one
app.use(Sentry.Handlers.errorHandler());
app.use(errorHandler);
```

Free tier covers small apps. Start here.

---

## The SLO mindset

**SLI** (Service Level Indicator) — a number you measure. E.g., "% of requests completing under 500ms."
**SLO** (Service Level Objective) — the target. "99.9% under 500ms."
**Error budget** — 100% - SLO = how much you're allowed to mess up.

You don't need these for day one, but learning the vocabulary early makes team discussions about reliability much more productive.

---

## Alerts — less is more

Pages should wake you up for things **you actually need to fix right now**. Not for "CPU at 80%" — the process can handle that. Pages for:
- Error rate > 1% for 5 minutes
- p95 latency > 2x baseline
- Health check failing
- Queue depth growing unbounded
- Disk almost full

If you're getting more than 1–2 pages a week, tune them down. Alert fatigue is real.

---

## The gotcha

**Don't log every request body in prod.** You will leak PII, passwords, tokens. Use a structured logger with redaction, and only log what you need for debugging.

**Don't scrape `/metrics` from the public internet.** Expose it on a separate port or protect it. It reveals your app's internals.

---

## Real examples

1. **GitHub's "reliability engineering"** — every service publishes standard RED (Rate/Errors/Duration) metrics. Incidents start with one dashboard: "which service's error rate spiked?" You identify the blast radius in 30 seconds instead of 30 minutes.
2. **Linear's latency budget** — they publicly target p95 < 100ms on every API call. Any PR that regresses that p95 gets blocked by CI. None of this is possible without histograms, which is exactly what you're about to add.
3. **Any small startup + Grafana Cloud** — the free tier gets you logs, metrics, traces, and dashboards for ~$0/month up to a few million events. There's no excuse anymore for shipping without observability.

---

## Apply to nodelearn today (~30 min)

Expose real Prometheus metrics + upgrade your health check.

1. `npm install prom-client`
2. Create `src/metrics.js`:
   ```js
   const client = require('prom-client');
   client.collectDefaultMetrics();
   const httpDuration = new client.Histogram({
     name: 'http_request_duration_seconds',
     help: 'HTTP request duration',
     labelNames: ['method', 'route', 'status'],
     buckets: [0.01, 0.05, 0.1, 0.3, 1, 3, 10],
   });
   module.exports = { client, httpDuration };
   ```
3. In `src/app.js`, add the histogram middleware early (after helmet/cors, before routes):
   ```js
   const { client, httpDuration } = require('./metrics');
   app.use((req, res, next) => {
     const end = httpDuration.startTimer();
     res.on('finish', () => end({
       method: req.method,
       route: req.route?.path || req.path || 'unknown',
       status: res.statusCode,
     }));
     next();
   });
   app.get('/metrics', async (req, res) => {
     res.set('Content-Type', client.register.contentType);
     res.end(await client.register.metrics());
   });
   ```
4. Upgrade `GET /health` to also ping the DB:
   ```js
   const prisma = require('./prisma');
   app.get('/health', async (req, res) => {
     try {
       await prisma.$queryRaw`SELECT 1`;
       res.json({ status: 'ok' });
     } catch (err) {
       res.status(503).json({ status: 'degraded' });
     }
   });
   ```
5. **Verify:**
   - Hit `/health`, `/tasks`, `/users/me` a few times with curl
   - `curl http://localhost:3000/metrics` → see `http_request_duration_seconds_bucket{route="/health",...}` and friends
   - Stop Postgres (`docker stop <id>` or `pg_ctl stop`) → `/health` returns 503. Start it back.
6. Commit: `git commit -am "day 17: metrics + real health"`

Your load balancer can now tell when your app is unhealthy without killing it prematurely.

---

## Next

→ `18-debugging.md` — how to actually find bugs when something's weird
