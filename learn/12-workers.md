# 12 — Workers, Cluster, PM2

> Node is single-threaded. Here's how you use more than one CPU core.

---

## The mental model

Two types of "slow":

| Problem | Solution |
|---|---|
| **I/O-bound** (DB, HTTP, files) | `async/await` + `Promise.all` — Node handles this beautifully |
| **CPU-bound** (parsing huge JSON, image processing, crypto, ML inference) | `worker_threads` — you need real threads |

If you run an image resize in your HTTP handler, **every other request blocks until it finishes**. The event loop is frozen. That's what `worker_threads` fixes.

---

## `worker_threads` — real parallelism

```js
// worker.js
const { parentPort } = require('node:worker_threads');

parentPort.on('message', (num) => {
  // Heavy CPU work — calculate primes up to num
  let primes = 0;
  for (let i = 2; i <= num; i++) {
    let isPrime = true;
    for (let j = 2; j * j <= i; j++) {
      if (i % j === 0) { isPrime = false; break; }
    }
    if (isPrime) primes++;
  }
  parentPort.postMessage(primes);
});
```

```js
// main.js
const { Worker } = require('node:worker_threads');

function countPrimes(num) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./worker.js');
    worker.on('message', resolve);
    worker.on('error', reject);
    worker.postMessage(num);
  });
}

// in a route — doesn't block the event loop
const primes = await countPrimes(10_000_000);
```

While the worker thinks, your server still handles other requests. Beautiful.

---

## Worker pools — don't spawn a worker per request

Spawning a new `Worker` is expensive (~50ms). For hot paths, keep a pool:

```
npm install piscina
```

```js
const Piscina = require('piscina');
const pool = new Piscina({ filename: './worker.js' });

// route handler:
const result = await pool.run(payload);  // reuses workers
```

`piscina` handles the pool, queue, and error propagation.

---

## When NOT to use workers

Don't use `worker_threads` for I/O. `async/await` is already non-blocking. Workers only help for **pure computation** that would otherwise freeze the event loop.

---

## `cluster` — scale across cores (the old way)

A different problem: you want your Express server to **use all 8 CPU cores** of your machine. `cluster` forks your process N times, each on the same port, and the OS load-balances.

```js
const cluster = require('node:cluster');
const os = require('node:os');

if (cluster.isPrimary) {
  for (let i = 0; i < os.cpus().length; i++) cluster.fork();
  cluster.on('exit', () => cluster.fork()); // auto-restart dead workers
} else {
  require('./server');  // each worker runs the full server
}
```

Works but you probably don't want this directly — **use PM2 or run multiple containers instead.** `cluster` is what PM2 uses under the hood.

---

## PM2 — the production process manager

```
npm install -g pm2
pm2 start src/server.js -i max  # one process per core
pm2 start src/workers/email.worker.js --name email-worker
pm2 save
pm2 startup
```

Features you get for free:

| Feature | What it does |
|---|---|
| **Clustering** | one process per CPU |
| **Auto-restart** | crashed process respawns in < 1 second |
| **Zero-downtime reload** | `pm2 reload all` — old workers finish requests, new ones take over |
| **Log aggregation** | merged stdout across all processes |
| **Monitoring** | `pm2 monit` for CPU/memory per process |
| **Startup scripts** | `pm2 startup` generates systemd/init config |

For small teams, PM2 is ~95% as good as Kubernetes and 0.1% the complexity.

---

## The architecture picture

```
                     ┌── web worker 1 ───┐
                     ├── web worker 2 ───┤
   NGINX ───▶ PM2 ───┼── web worker 3 ───┤   (all on port 3000)
                     └── web worker 4 ───┘
                     │
                     ├── email worker (separate, reads from Redis queue)
                     └── image worker (separate, worker_threads pool inside)
```

- **Web workers** serve HTTP. 1 per CPU.
- **Background workers** process queues. 1 or 2 is plenty.
- **Inside** a worker, use `worker_threads` for CPU-bound tasks.

---

## Shared state between workers?

**You can't share memory.** Every cluster worker is a separate process with its own RAM. If they need to share state (session store, cache, rate limit counters), put it in **Redis**.

Covered in `14-redis.md`.

---

## The gotcha

Your Express app has in-memory state (e.g., a `Map` of WebSocket connections). When you cluster it, **each worker has its own Map**. A client connected to worker 1 cannot be messaged from worker 2. This is the #1 bug when people first cluster.

Fix: Redis pub/sub, or sticky sessions at the load balancer.

---

## Real examples

1. **`sharp` (image library)** — every large thumbnail resize in Next.js Image Optimization runs in `worker_threads` under the hood. Without it, one image upload would pause every other request on the server.
2. **PDF generation** — libraries like `puppeteer` or `pdfkit` are CPU-heavy. Production apps offload them to worker pools. "Export to PDF" buttons work because of `piscina`.
3. **Password hashing benchmarks** — if you ever need to hash 10,000 passwords (bulk user import), running them inline freezes your server for ~40 minutes. A worker pool finishes in ~5 minutes across cores, and the main thread stays responsive the whole time.

---

## Apply to nodelearn today (~30 min)

Feel the event loop freeze, then fix it with a worker.

1. First, the BAD version. Add to `src/routes/users.routes.js`:
   ```js
   router.get('/cpu-inline/:n', (req, res) => {
     const n = Math.min(Number(req.params.n), 50_000_000);
     let primes = 0;
     for (let i = 2; i <= n; i++) {
       let isPrime = true;
       for (let j = 2; j * j <= i; j++) if (i % j === 0) { isPrime = false; break; }
       if (isPrime) primes++;
     }
     res.json({ primes });
   });
   ```
2. Start the server. In one terminal: `curl http://localhost:3000/users/cpu-inline/10000000` (takes ~3s). In a second terminal (DURING the first): `curl http://localhost:3000/health`. **Watch `/health` hang** until the prime calc finishes. That's the event loop, frozen.
3. Now create `src/workers/primes.worker.js`:
   ```js
   const { parentPort } = require('node:worker_threads');
   parentPort.on('message', (n) => {
     let primes = 0;
     for (let i = 2; i <= n; i++) {
       let isPrime = true;
       for (let j = 2; j * j <= i; j++) if (i % j === 0) { isPrime = false; break; }
       if (isPrime) primes++;
     }
     parentPort.postMessage(primes);
   });
   ```
4. Add a non-blocking route:
   ```js
   const { Worker } = require('node:worker_threads');
   const path = require('node:path');

   router.get('/cpu-worker/:n', (req, res) => {
     const n = Math.min(Number(req.params.n), 50_000_000);
     const worker = new Worker(path.join(__dirname, '..', 'workers', 'primes.worker.js'));
     worker.once('message', (primes) => { res.json({ primes }); worker.terminate(); });
     worker.postMessage(n);
   });
   ```
5. **Verify:** hit `/users/cpu-worker/10000000`. During the 3s calc, hit `/health` in another terminal — it responds instantly. Event loop never froze.
6. Commit: `git commit -am "day 12: worker threads"`

Delete the `/cpu-inline` route after. It was there to teach you the lesson, not to ship.

---

## Next

→ `13-buffers.md` — binary data, encoding, the byte layer
