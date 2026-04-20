# 14 — Redis

> In-memory key-value store. The universal glue for scaled Node apps.

---

## What Redis is (and isn't)

**Is:** a super-fast memory-resident store. Get/set keys in microseconds. Data structures: strings, lists, sets, hashes, sorted sets, streams. Optionally persisted to disk.

**Isn't:** a primary database. Don't store your users in Redis. Store them in Postgres and *cache* them in Redis.

---

## Install + connect

```
npm install ioredis
```

```js
// src/redis.js
const Redis = require('ioredis');

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: 6379,
});

module.exports = redis;
```

Same module-singleton pattern as your Prisma client.

Run Redis locally:
```
docker run -p 6379:6379 redis
```

---

## Use case 1: Caching

The default tool for "this query is slow and the result rarely changes."

```js
async function getUserWithCache(id) {
  const cacheKey = `user:${id}`;

  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const user = await prisma.user.findUnique({ where: { id } });
  if (user) {
    await redis.set(cacheKey, JSON.stringify(user), 'EX', 300); // 5 min TTL
  }
  return user;
}
```

**Rule:** always set a TTL (`'EX', seconds`). Unbounded caches are the road to OOM.

**Invalidation:** when a user is updated, delete the cache key:
```js
await redis.del(`user:${id}`);
```

---

## Use case 2: Rate limiting

Protect `/auth/login` from brute force:

```js
async function rateLimit(key, limit, windowSec) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSec);
  if (count > limit) throw AppError.tooMany('Too many requests');
}

// usage:
await rateLimit(`login:${req.ip}`, 5, 60);  // 5 attempts per 60s per IP
```

That's a working rate limiter in 10 lines. For production, use the `rate-limiter-flexible` library — it handles edge cases (atomic counts, cluster sync).

---

## Use case 3: Session store

Instead of JWTs, store sessions in Redis (revocable, not stolen-token-vulnerable):

```js
await redis.set(`session:${sessionId}`, JSON.stringify(user), 'EX', 86400);
// later:
const raw = await redis.get(`session:${sessionId}`);
const user = raw ? JSON.parse(raw) : null;
```

One-line logout: `redis.del('session:' + sessionId)`. Try doing that with JWT.

---

## Use case 4: Pub/Sub (the WebSocket scaling fix)

Two Node instances behind a load balancer. Client A on instance 1, client B on instance 2. A sends a chat message — how does B see it?

```js
// instance 1 receives the message
await redis.publish('chat', JSON.stringify({from: 'A', text: 'hi'}));

// both instances subscribe on startup
const sub = new Redis();  // separate connection
sub.subscribe('chat');
sub.on('message', (channel, msg) => {
  const data = JSON.parse(msg);
  // broadcast to all local WebSocket clients
});
```

Pub/sub fans out across every subscriber. Perfect for the cross-instance WebSocket problem.

---

## Use case 5: BullMQ backing

You already installed Redis for BullMQ (file 07). Same server, different keys. Redis is the backbone.

---

## Use case 6: Distributed locks

"Only one worker should run this cron job across all servers":

```js
async function withLock(key, ttlSec, fn) {
  const ok = await redis.set(key, 'locked', 'NX', 'EX', ttlSec);
  if (!ok) return;  // someone else has the lock
  try { return await fn(); }
  finally { await redis.del(key); }
}

await withLock('cron:daily-report', 60, async () => {
  await runDailyReport();
});
```

`NX` = only set if key doesn't exist. Atomic. Reliable.

For production-grade distributed locking, use `redlock` — it handles fencing and Redis failures.

---

## Data structures beyond strings

| Type | Use |
|---|---|
| **Hash** | `user:123 { name, email, ... }` — cheaper than JSON.stringify for one-field updates |
| **List** | queues, recent-items timeline |
| **Set** | unique collections (e.g., "users who liked post X") |
| **Sorted Set** | leaderboards, time-ordered data, priority queues |
| **Stream** | replacement for Kafka for small workloads |
| **HyperLogLog** | count unique items with ~12KB memory |
| **Geo** | radius queries on lat/lng |

You'll use string + hash + sorted set 90% of the time.

---

## The gotchas

1. **Redis is RAM.** Going over your memory limit means either eviction (oldest keys dropped) or write failures. Set a `maxmemory` policy.
2. **Persistence is optional.** By default Redis writes to disk periodically (RDB snapshots). You CAN lose recent writes on a crash. Enable AOF for stricter durability.
3. **One connection, many commands.** `ioredis` pipelines automatically, but don't `new Redis()` inside a request handler — that's a new TCP connection every time. Module-level singleton, always.
4. **Keys have no structure.** Use `namespace:id` conventions (`user:123`, `task:456`) for grep-ability. Redis has `SCAN` but no `WHERE`.

---

## Real examples

1. **Shopify's product pages at peak** — Black Friday, a single popular product gets 10,000 page views/sec. The product data is cached in Redis with a 30-second TTL, so Postgres sees 1 query per 30 seconds, not 300,000. Same idea, different scale.
2. **GitHub API rate limits** — every token gets a counter in Redis (`rate:<token>`). One `INCR` per call, one `EXPIRE` on first call. 5000 reqs/hour per token enforced with 10 lines of code.
3. **Discord's "last seen" timestamps** — every channel remembers when each user last read it, in Redis. Billions of keys, microsecond reads. The "unread" badge you see on your Discord sidebar is a `GET` + compare.
4. **Vercel edge cache purges** — when you redeploy, Vercel publishes to a Redis channel; every edge node subscribes and drops its in-memory cache. Pub/sub again, at planet scale.

---

## Apply to nodelearn today (~25 min)

Cache the user profile lookup.

1. Make sure Redis is running (`docker run -p 6379:6379 redis` or use the one you started on day 07).
2. `npm install ioredis`
3. Create `src/redis.js`:
   ```js
   const Redis = require('ioredis');
   const redis = new Redis({ host: 'localhost', port: 6379 });
   redis.on('error', (err) => console.error('redis error:', err.message));
   module.exports = redis;
   ```
4. Rewrite `src/services/users.service.js`:
   ```js
   const prisma = require('../prisma');
   const redis = require('../redis');
   const AppError = require('../errors/app-error');

   async function getProfile(userId) {
     const cacheKey = `user:${userId}`;
     const cached = await redis.get(cacheKey);
     if (cached) {
       console.log('[cache] HIT', cacheKey);
       return JSON.parse(cached);
     }
     console.log('[cache] MISS', cacheKey);
     const user = await prisma.user.findUnique({
       where: { id: userId },
       select: { id: true, email: true, name: true, createdAt: true },
     });
     if (!user) throw AppError.notFound('User not found');
     await redis.set(cacheKey, JSON.stringify(user), 'EX', 300);
     return user;
   }
   module.exports = { getProfile };
   ```
5. **Verify:**
   - `curl http://localhost:3000/users/me -H "Authorization: Bearer <token>"` → server logs `[cache] MISS`
   - Hit it again → server logs `[cache] HIT`, and the response is visibly faster
   - Restart Redis (`docker restart <id>`) → next call is MISS again, as expected
6. Commit: `git commit -am "day 14: redis cache"`

You just cut ~90% of your user-profile DB load with one module.

---

## Next

→ `15-security.md` — helmet, rate limiting, CORS, safe uploads
