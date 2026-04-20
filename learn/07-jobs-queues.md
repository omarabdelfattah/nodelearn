# 07 — Background Jobs with BullMQ

> Some work shouldn't make the user wait. That's what queues are for.

---

## The problem

User registers. You want to:
1. Save them to the DB  ← fast, block for this
2. Send a welcome email  ← slow, takes 2 seconds
3. Generate a profile avatar  ← slow, takes 4 seconds
4. Notify analytics  ← sometimes fails

If you do all 4 inside the HTTP request, the user waits 6 seconds and a single failure breaks the whole flow.

**Fix:** do step 1 synchronously. Push 2–4 to a queue. Return 201 immediately. A separate **worker** process handles the queue on its own time.

---

## The stack

**BullMQ** (the library) + **Redis** (the backing store).

```
npm install bullmq
```

Redis is the database queues live in. Install separately (or run via Docker: `docker run -p 6379:6379 redis`).

---

## The two sides

**Producer** (your web server): adds jobs.
**Worker** (separate process): runs jobs.

Same code can do both, but **run them as separate processes in production** so crashing a worker doesn't kill your API.

---

## Producer — add a job

```js
const { Queue } = require('bullmq');

const emailQueue = new Queue('email', {
  connection: { host: 'localhost', port: 6379 },
});

async function sendWelcomeEmail(userId) {
  await emailQueue.add('welcome', { userId }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
  });
}
```

In your auth service:
```js
await sendWelcomeEmail(user.id);  // returns in milliseconds
return { user, token };            // respond immediately
```

---

## Worker — do the job

Separate file `src/workers/email.worker.js`:

```js
const { Worker } = require('bullmq');
const prisma = require('../prisma');

const worker = new Worker('email', async (job) => {
  if (job.name === 'welcome') {
    const user = await prisma.user.findUnique({ where: { id: job.data.userId } });
    await sendEmail(user.email, 'Welcome!', 'Thanks for signing up.');
  }
}, {
  connection: { host: 'localhost', port: 6379 },
});

worker.on('completed', (job) => console.log(`done: ${job.id}`));
worker.on('failed', (job, err) => console.error(`failed: ${job.id}`, err));
```

Run it: `node src/workers/email.worker.js`

That's it. Now `package.json` looks like:
```json
"scripts": {
  "dev": "node --watch src/server.js",
  "worker:email": "node --watch src/workers/email.worker.js"
}
```

Two terminals, two commands.

---

## Job options you'll actually use

| Option | What it does |
|---|---|
| `attempts: 3` | retry 3 times on failure |
| `backoff: { type: 'exponential', delay: 1000 }` | wait 1s, 2s, 4s between retries |
| `delay: 60000` | don't run for 60 seconds after being added |
| `removeOnComplete: 100` | keep the last 100 successful jobs, prune older |
| `removeOnFail: 1000` | same for failed jobs |
| `priority: 1` | lower number = higher priority |

---

## Scheduled (cron-like) jobs

```js
await emailQueue.add('digest', {}, {
  repeat: { pattern: '0 9 * * *' }, // every day at 9am
});
```

Done. Cron built in.

---

## The gotchas

1. **Idempotency:** a job might run twice (retry after partial success). Design job handlers so running twice is safe. Example: check "email already sent to this user?" before sending.
2. **Job payload size:** don't put huge blobs in the job. Put a DB id; let the worker fetch.
3. **Worker crashes:** BullMQ requeues stuck jobs automatically (with a lock timeout).
4. **Dev vs prod Redis:** use separate Redis databases (`db: 0` for dev, `db: 1` for test).

---

## When BullMQ is overkill

For "fire and forget, nobody cares if it fails" — use `setImmediate(() => doTheThing())` and move on. Queues add complexity; only pay it when you need retries, scheduling, or durability.

---

## Real examples

1. **Notion's image processing** — paste an image into a page, Notion enqueues a job to generate 4 thumbnail sizes. The paste returns instantly; the thumbnails appear a second later. The alternative (inline resize) would block the request for 3 seconds per upload.
2. **Shopify's order fulfillment** — placing an order emits ~15 background jobs (inventory decrement, fraud check, receipt email, Pixel events, webhook dispatch to apps). The customer sees "Thanks!" in 200ms; the work takes minutes.
3. **Every "we'll email you when it's ready" feature** — CSV exports, PDF reports, data migrations, account deletion. All the same pattern: request → enqueue → immediate ack → worker runs → email when done.

---

## Apply to nodelearn today (~30 min)

Add your first real background job.

1. Start Redis: `docker run -p 6379:6379 redis` (or local install)
2. `npm install bullmq`
3. Create `src/queues/email.queue.js`:
   ```js
   const { Queue } = require('bullmq');
   const connection = { host: 'localhost', port: 6379 };
   const emailQueue = new Queue('email', { connection });
   module.exports = emailQueue;
   ```
4. Create `src/workers/email.worker.js`:
   ```js
   const { Worker } = require('bullmq');
   const connection = { host: 'localhost', port: 6379 };

   new Worker('email', async (job) => {
     if (job.name === 'welcome') {
       console.log(`[worker] sending welcome to ${job.data.email}`);
       await new Promise(r => setTimeout(r, 500)); // fake send
       console.log(`[worker] done ${job.id}`);
     }
   }, { connection });

   console.log('email worker running');
   ```
5. In `src/services/auth.service.js`, enqueue after register:
   ```js
   const emailQueue = require('../queues/email.queue');
   // inside register, right before the return:
   await emailQueue.add('welcome', { email: user.email }, { attempts: 3 });
   ```
6. Add to `package.json`: `"worker:email": "node --watch src/workers/email.worker.js"`
7. **Verify:** two terminals — `npm run dev` and `npm run worker:email`. Register a user. Watch the worker terminal log the welcome job within ~100ms of the API returning.
8. Commit: `git commit -am "day 07: background jobs"`

Your API is now instant even if emails are slow. That's the whole value of queues.

---

## Next

→ `08-env-secrets.md` — managing config and secrets correctly
