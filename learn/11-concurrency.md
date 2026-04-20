# 11 — Concurrency: Promises & AbortController

> Running things in parallel, with limits, and knowing when to give up.

---

## The mental model

Node is single-threaded for **your code**. But I/O (DB queries, HTTP requests, file reads) happens in libuv's thread pool or via the OS. So while you're waiting on one thing, you can start ten more. That's what `Promise.all` gives you.

---

## `Promise.all` — parallel, all-or-nothing

```js
const [user, tasks, posts] = await Promise.all([
  prisma.user.findUnique({ where: { id } }),
  prisma.task.findMany({ where: { userId: id } }),
  prisma.post.findMany({ where: { authorId: id } }),
]);
```

Three queries run concurrently instead of sequentially. ~3x faster.

**Gotcha:** if ANY promise rejects, the whole `Promise.all` rejects immediately. The others keep running (you just can't get their results). Use this when you need **all** of them to succeed.

---

## `Promise.allSettled` — parallel, report everything

```js
const results = await Promise.allSettled([
  sendEmail(user),
  notifySlack(user),
  updateAnalytics(user),
]);

for (const r of results) {
  if (r.status === 'fulfilled') console.log('ok:', r.value);
  else console.error('failed:', r.reason);
}
```

Returns an array of `{status, value}` or `{status, reason}` for each. **Never rejects.** Use when you want all of them to run even if some fail.

---

## `Promise.race` — whichever finishes first

```js
const result = await Promise.race([
  fetchFromPrimary(),
  fetchFromCache(),
]);
```

First to resolve OR reject wins. Useful for timeouts, fastest-source patterns.

---

## `Promise.any` — first *success*

```js
const data = await Promise.any([
  fetch('https://mirror1.com/file'),
  fetch('https://mirror2.com/file'),
  fetch('https://mirror3.com/file'),
]);
```

Ignores failures, returns the first success. If all fail, throws `AggregateError`.

---

## The subtle killer: `Promise.all` with `.map`

```js
const results = await Promise.all(ids.map(id => fetchUser(id)));
```

If `ids.length === 10000`, you just fired **10,000 concurrent HTTP requests**. Your target API will rate-limit you or your own process will crash with too many sockets.

---

## Concurrency limits with `p-limit`

```
npm install p-limit
```

```js
const pLimit = require('p-limit');
const limit = pLimit(10);  // max 10 concurrent

const results = await Promise.all(
  ids.map(id => limit(() => fetchUser(id)))
);
```

Still parallel, but never more than 10 at once. The default tool for this.

**Or, roll it by hand:**

```js
async function mapLimit(items, limit, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += limit) {
    const batch = items.slice(i, i + limit);
    results.push(...await Promise.all(batch.map(fn)));
  }
  return results;
}
```

---

## `AbortController` — the modern cancellation pattern

```js
const ctrl = new AbortController();

setTimeout(() => ctrl.abort(), 5000);

try {
  const res = await fetch('https://slow-api.com', { signal: ctrl.signal });
} catch (err) {
  if (err.name === 'AbortError') console.log('timed out');
}
```

Works with: `fetch`, `setTimeout`, event listeners, streams, `fs` operations, and any library that accepts an `AbortSignal`.

---

## Shortcut: `AbortSignal.timeout(ms)`

```js
const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
```

Built into modern Node. Cancels automatically after the timeout. Cleanest timeout pattern there is.

---

## Propagating an abort signal

If a request aborts, you usually want every downstream call to also abort. Pass the signal through:

```js
async function getDashboard(userId, signal) {
  const [user, tasks] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    fetch(`https://activity.io/${userId}`, { signal }),
  ]);
  return { user, tasks: await tasks.json() };
}
```

Express 5 gives you `req.signal` on every request — it aborts when the client disconnects. Use it for long operations.

---

## Mental model summary

| Need | Use |
|---|---|
| All must succeed, run in parallel | `Promise.all` |
| All run, some may fail, I want results either way | `Promise.allSettled` |
| First finish wins | `Promise.race` |
| First **success** wins | `Promise.any` |
| Limit parallelism | `p-limit` or `mapLimit` |
| Cancel in-flight | `AbortController` / `AbortSignal.timeout` |

---

## Real examples

1. **A dashboard endpoint** — `/dashboard` needs user profile, last 5 tasks, unread notifications, and billing status. Sequentially: 4 × 50ms = 200ms. With `Promise.all`: ~50ms. Same code size. 4x user-visible win.
2. **Sending to 3 external services on signup** — email, Slack, analytics. Use `Promise.allSettled`: if Slack is down, signup still succeeds, the other two run, the failure gets logged but doesn't break the user flow.
3. **Hedged requests at Netflix** — some systems fire a primary request AND a backup after 50ms, take whichever responds first (`Promise.race`). Cuts tail latency at the cost of extra traffic. The whole "p99 latency" obsession rests on tricks like this.
4. **Browser tab closes mid-request** — Express 5 aborts `req.signal`. Every downstream `fetch`/DB call you pass that signal to gets cancelled automatically. Saves real CPU and external API spend.

---

## Apply to nodelearn today (~25 min)

Add a dashboard endpoint that fans out three parallel queries with a timeout.

1. In `src/services/users.service.js`, add:
   ```js
   async function getDashboard(userId, signal) {
     const [user, taskCount, recentTasks] = await Promise.all([
       prisma.user.findUnique({
         where: { id: userId },
         select: { id: true, email: true, name: true, createdAt: true },
       }),
       prisma.task.count({ where: { userId } }),
       prisma.task.findMany({
         where: { userId },
         orderBy: { createdAt: 'desc' },
         take: 5,
       }),
     ]);
     if (signal?.aborted) throw new Error('aborted');
     return { user, taskCount, recentTasks };
   }

   module.exports = { ...module.exports, getDashboard };
   ```
2. In `src/routes/users.routes.js`:
   ```js
   router.get('/dashboard', auth, asyncHandler(async (req, res) => {
     const signal = AbortSignal.any([req.signal, AbortSignal.timeout(3000)]);
     res.json(await usersService.getDashboard(req.user.userId, signal));
   }));
   ```
3. **Verify:**
   - `curl http://localhost:3000/users/dashboard -H "Authorization: Bearer <token>"`
   - Response should come back in one round-trip, roughly as fast as the SLOWEST of the 3 queries — not their sum.
   - Add `console.time('dash')` / `console.timeEnd('dash')` around the `Promise.all` and compare against sequential awaits to feel the speedup.
4. Commit: `git commit -am "day 11: parallel dashboard"`

This is the #1 trick for making endpoints feel fast.

---

## Next

→ `12-workers.md` — real parallelism with `worker_threads` and `cluster`
