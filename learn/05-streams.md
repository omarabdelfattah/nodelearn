# 05 — Streams Deep Dive

> You already used one stream (SSE `res.write`). This file is the rest of the iceberg.

---

## Why streams matter (the one-sentence pitch)

**Process data in chunks without loading it all into RAM.** Whether it's a 10GB log file, a live video feed, or a database query returning a million rows — streams let Node handle it in constant memory.

---

## The four stream types

| Type | What it does | Example |
|---|---|---|
| **Readable** | you read data from it | `fs.createReadStream('big.csv')` |
| **Writable** | you write data to it | `res` (the HTTP response) |
| **Duplex** | both | TCP socket |
| **Transform** | reads, transforms, writes | gzip, parse CSV, encrypt |

You'll use Readable and Transform 95% of the time.

---

## The old way vs the new way

**Old (still everywhere):**
```js
stream.on('data', chunk => { ... });
stream.on('end', () => { ... });
stream.on('error', err => { ... });
```

**New (Node 10+):** async iterators —
```js
for await (const chunk of stream) {
  // process chunk
}
```

Cleaner, supports `try/catch`, feels like normal async code.

---

## `pipeline()` — the safe pipe

You've seen `.pipe()`:
```js
readStream.pipe(res);
```

It works but **doesn't forward errors properly**. Use `pipeline` instead:

```js
const { pipeline } = require('node:stream/promises');
const { createReadStream, createWriteStream } = require('node:fs');
const { createGzip } = require('node:zlib');

await pipeline(
  createReadStream('input.txt'),
  createGzip(),
  createWriteStream('output.txt.gz')
);
```

Chain as many steps as you want. Errors propagate. Cleanup is automatic.

---

## Transform streams — the Node superpower

A Transform stream reads input, modifies each chunk, writes output. Example: uppercase everything flowing through.

```js
const { Transform } = require('node:stream');

const upper = new Transform({
  transform(chunk, encoding, cb) {
    cb(null, chunk.toString().toUpperCase());
  },
});

await pipeline(
  createReadStream('lowercase.txt'),
  upper,
  createWriteStream('upper.txt')
);
```

**Use case:** CSV parsing, JSON line processing, encryption, compression, log filtering.

---

## Backpressure — the bit you can ignore until you can't

When a fast Readable feeds a slow Writable, data piles up in memory. Streams solve this: the Writable says "I'm full, pause" and the Readable pauses until it drains.

`.pipe()` and `pipeline()` handle backpressure for you. **Just don't call `.push()` in a loop without listening to the return value.** That's the one way to break it.

---

## Real example: stream Prisma results

Instead of `findMany()` loading 100k rows into memory, use Prisma's `$queryRaw` with a cursor or an async generator:

```js
async function* streamTasks(userId) {
  let cursor = undefined;
  while (true) {
    const batch = await prisma.task.findMany({
      where: { userId },
      take: 100,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { id: 'asc' },
    });
    if (batch.length === 0) break;
    for (const row of batch) yield row;
    cursor = batch[batch.length - 1].id;
  }
}

// in a route:
res.setHeader('Content-Type', 'application/x-ndjson');
for await (const task of streamTasks(userId)) {
  res.write(JSON.stringify(task) + '\n');
}
res.end();
```

This scales from 10 rows to 10 million rows using the same ~1MB of RAM.

---

## Real examples

1. **AWS S3 multipart upload** — when you upload a 5GB video, the AWS SDK reads it via `createReadStream`, splits it into chunks, uploads each chunk, and reassembles server-side. The "streaming upload" you see in the progress bar is exactly this pattern.
2. **Vercel log drain** — every request your Next.js app makes gets piped as JSON lines to a long-lived HTTP connection via `pipeline()`. Constant memory, unbounded log volume.
3. **A CSV-to-JSON webhook import** — customer uploads a 2 million row CSV to your `/import` endpoint. You pipe the `req` body through a CSV parser Transform, an enrichment Transform (add user id, validate), then a batch writer into Postgres. RAM stays flat. Job takes 3 minutes instead of OOM'ing after 30 seconds.

---

## The gotcha

**Always handle the `'error'` event on a stream**, or the process crashes with an unhandled error:

```js
stream.on('error', err => { /* handle */ });
```

`pipeline()` does this for you. One more reason to use it.

---

## Apply to nodelearn today (~25 min)

Upgrade `src/routes/stream.routes.js` — replace the fake CSV generator with a real one that streams actual tasks from Prisma.

1. Open `src/routes/stream.routes.js`. Find the `/csv` route with the fake 1000-row loop.
2. Replace it with a real export that pages through the DB:
   ```js
   const prisma = require('../prisma');
   const auth = require('../middleware/auth');

   router.get('/tasks.ndjson', auth, async (req, res) => {
     res.setHeader('Content-Type', 'application/x-ndjson');
     res.setHeader('Cache-Control', 'no-cache');

     let cursor = undefined;
     while (true) {
       const batch = await prisma.task.findMany({
         where: { userId: req.user.userId },
         take: 100,
         ...(cursor && { skip: 1, cursor: { id: cursor } }),
         orderBy: { id: 'asc' },
       });
       if (batch.length === 0) break;
       for (const t of batch) res.write(JSON.stringify(t) + '\n');
       cursor = batch[batch.length - 1].id;
     }
     res.end();
   });
   ```
3. Create ~10 tasks via curl first.
4. **Verify:**
   - `curl http://localhost:3000/stream/tasks.ndjson -H "Authorization: Bearer <token>"` → one JSON object per line, streamed
   - The memory footprint stays flat even if you had 1M rows (it won't, but trust the pattern)
5. Commit: `git commit -am "day 05: real streaming export"`

You just turned an SSE toy into a real, scalable data export endpoint.

---

## Next

→ `06-websockets.md` — two-way real-time with `ws`
