# 19 — PostgreSQL Deep

> Prisma makes the easy stuff easy. You still need to understand what it's doing.

---

## Why this matters

At some point, a query will be slow. Prisma's docs won't help. The answer lives in Postgres — `EXPLAIN`, indexes, and transactions. Learn these once, use them forever.

---

## Indexes — the single biggest lever

An index is a pre-sorted lookup structure. Without it, Postgres scans every row. With it, ~O(log n).

**Rule of thumb:** if a query filters or sorts by a column, that column usually needs an index.

In Prisma:
```prisma
model Task {
  id        String   @id @default(uuid())
  userId    String
  completed Boolean  @default(false)
  createdAt DateTime @default(now())

  @@index([userId])                    // fast WHERE userId = ?
  @@index([userId, completed])         // fast WHERE userId = ? AND completed = ?
  @@index([userId, createdAt(sort: Desc)]) // fast ORDER BY createdAt DESC
}
```

Compound indexes are order-sensitive. `[userId, createdAt]` helps queries that filter by `userId` (with optional order by `createdAt`), but NOT queries that filter by `createdAt` alone.

### Mental rule: index the "leftmost prefix"
For index `[a, b, c]`:
- `WHERE a = ?` → uses index
- `WHERE a = ? AND b = ?` → uses index
- `WHERE a = ? AND b = ? AND c = ?` → uses index
- `WHERE b = ?` alone → does NOT use index (skips `a`)

---

## `EXPLAIN ANALYZE` — see what Postgres is actually doing

```sql
EXPLAIN ANALYZE SELECT * FROM "Task" WHERE "userId" = 'xxx' ORDER BY "createdAt" DESC;
```

Output (simplified):
```
Index Scan using "Task_userId_createdAt_idx" on "Task"  (cost=0.28..8.30 rows=1)
  Index Cond: (userId = 'xxx')
Planning Time: 0.1 ms
Execution Time: 0.3 ms
```

**Things to look for:**
- **`Seq Scan`** = full table scan. Bad on large tables. Add an index.
- **`Index Scan`** = using an index. Good.
- **`Index Only Scan`** = using an index AND not touching the table at all (because the index has all columns you need). Excellent.
- **`rows` vs actual rows** = if estimate is way off, your stats are stale — run `ANALYZE`.
- **Execution Time** = the real number.

---

## `N+1` queries — the #1 ORM killer

```js
const users = await prisma.user.findMany();
for (const user of users) {
  user.tasks = await prisma.task.findMany({ where: { userId: user.id } });
}
```

100 users = 101 queries. Looks innocent, destroys performance.

**Fix with `include`:**
```js
const users = await prisma.user.findMany({
  include: { tasks: true },
});
```

Prisma does it in 2 queries (users + tasks in one go, joined in memory).

**Detect it:** enable query logging (`new PrismaClient({ log: ['query'] })`) and watch the console. If you see 100 queries per request, you have an N+1.

---

## Transactions — all-or-nothing

If you write to two tables and the second fails, you want the first rolled back.

```js
await prisma.$transaction(async (tx) => {
  const user = await tx.user.create({ data: {...} });
  await tx.profile.create({ data: { userId: user.id, ... } });
});
```

If **any** operation inside throws, **all** are rolled back. Atomic.

For simple batched writes, pass an array:
```js
await prisma.$transaction([
  prisma.user.update(...),
  prisma.audit.create(...),
]);
```

### Isolation levels

```js
await prisma.$transaction(async (tx) => {...}, {
  isolationLevel: 'Serializable',  // strictest
});
```

Default is `ReadCommitted` (usually fine). Go `Serializable` when you're computing "take N rows then write based on them" and need perfect consistency.

---

## Connection pooling

Each Prisma client holds a pool of connections. Default is (num_cpus × 2) + 1.

**Problem in serverless/Lambda:** every request = new Prisma client = new connections. Postgres dies at ~100 concurrent connections.

**Fix:** use **pgBouncer** or **Prisma's data proxy** / Accelerate in front of Postgres.

For traditional servers (your case), one Prisma client for the lifetime of the process is correct. Your current setup is good.

---

## Migrations — the sane workflow

In dev:
```
npx prisma migrate dev --name add_completed_field
```
Creates a SQL file in `prisma/migrations/`, applies it, regenerates the client.

In prod:
```
npx prisma migrate deploy
```
Applies any pending migrations. No prompts, no schema drift.

**Rule:** never edit an applied migration. If it's wrong, write a new one that fixes it.

---

## Safe migration patterns

**Adding a non-nullable column:**
1. Migration A: add column as nullable
2. Deploy app that writes to it
3. Backfill existing rows: `UPDATE ... SET col = default_value WHERE col IS NULL`
4. Migration B: set column NOT NULL

This is 3 deploys, not 1. Annoying. Correct.

**Never:**
- `DROP COLUMN` while old app code still reads it
- Rename columns (do add-new + dual-write + backfill + remove-old)
- Add a `UNIQUE` constraint without first checking for duplicates

---

## Useful Postgres features you might not know

| Feature | Why |
|---|---|
| **JSONB columns** | schema-flexible fields, still queryable and indexable |
| **Generated columns** | auto-computed from other columns |
| **Partial indexes** | `WHERE is_active = true` — smaller, faster |
| **`EXCLUDE` constraints** | range/geometric uniqueness (e.g., no double-booked rooms) |
| **`RETURNING`** | get back the just-inserted row in one query |
| **`ON CONFLICT`** | upsert semantics: `INSERT ... ON CONFLICT (email) DO UPDATE ...` |
| **Materialized views** | cached query results, refreshed on schedule |

Prisma supports most of these; check the docs.

---

## psql survival kit

```
\l              list databases
\c dbname       connect to a database
\dt             list tables
\d "User"       describe a table (columns, indexes, constraints)
\di             list indexes
\df             list functions
\q              quit
\timing         show query execution time
\x              expanded output (rows as column:value)
```

Use `psql` for quick investigation. It's faster than Prisma Studio for 10-second checks.

---

## Real examples

1. **The "why is my dashboard slow?" story** — every app eventually adds a dashboard. The dashboard query joins 4 tables, filters by `userId`, sorts by `createdAt`. Without the right compound index, it's 800ms. With `@@index([userId, createdAt])`, it's 8ms. Same code, 100x improvement.
2. **Instagram's feed query** — famously has a compound index on `(user_id, created_at DESC)` and the entire "fetch feed" endpoint is that one index. The index IS the product's performance.
3. **A Black Friday incident** — some team launched a new feature with a missing index. Everything ran fine in dev (10 rows). Went live. Prod table had 10M rows. Query went from 2ms to 12 seconds. Site down until an ops engineer ran `CREATE INDEX CONCURRENTLY`. Moral: `EXPLAIN ANALYZE` before shipping, not after.

---

## Apply to nodelearn today (~30 min)

Find and fix a slow query with your own eyes.

1. Open `psql`:
   ```
   PGPASSWORD=postgres psql -U postgres -h localhost -d nodelearn
   ```
2. Bulk-insert 10,000 fake tasks for your existing user (replace `<your-user-id>`):
   ```sql
   INSERT INTO "Task" (id, title, completed, "userId", "createdAt", "updatedAt")
   SELECT
     gen_random_uuid(),
     'task ' || i,
     i % 2 = 0,
     '<your-user-id>',
     NOW() - (i || ' minutes')::interval,
     NOW()
   FROM generate_series(1, 10000) i;
   ```
3. Run the query your `tasks.service.list` uses:
   ```sql
   EXPLAIN ANALYZE
   SELECT * FROM "Task"
   WHERE "userId" = '<your-user-id>'
   ORDER BY "createdAt" DESC
   LIMIT 100;
   ```
4. Look at the plan. If you see `Seq Scan`, you're scanning all 10k rows every time.
5. Open `prisma/schema.prisma` and add:
   ```prisma
   model Task {
     // ... existing fields
     @@index([userId, createdAt(sort: Desc)])
   }
   ```
6. Run `npx prisma migrate dev --name add_task_userid_created_index`
7. Rerun the EXPLAIN ANALYZE. Look for `Index Scan using "Task_userId_createdAt_idx"`. Compare the execution times — often 20-100x.
8. Commit: `git commit -am "day 19: task index"`

You just did real DB performance work. This is the skill that separates "works in dev" from "scales in prod."

---

## Next

→ `20-typescript.md` — TS for Node backends, without the framework drama
