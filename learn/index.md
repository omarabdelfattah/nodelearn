# The Node.js Journey — Your Map

> 23 short files. Each is a 3-minute read with a hands-on task at the end.
> Every day you touch your own `nodelearn` project and leave it a little richer.

---

## The Rule

Read **one file per sitting**. Do the "Apply to nodelearn today" at the end. Close the laptop.
Come back fresh for the next. Never two in a row — your brain needs closure.

---

## The shape of every file

```
Why this matters      → 1 paragraph, the hook
30-second example     → the tiniest working code
Real examples         → 2–3 places you'd meet this in real products
The gotcha            → the bug everyone hits once
Apply to nodelearn today → 20 min task with real file paths in src/
Next                  → link to the next file
```

If any section bores you, skip to the next heading. You won't miss anything.

---

## Day 0 — Recap What You Already Built

| # | File | What you learn |
|---|---|---|
| 00 | `00-foundation.md` | the 8 Node ideas already baked into your code |

**Start here even if you already read LEARN.md.** It's the checklist that turns "I read it" into "I can explain it without looking."

---

## Tier 1 — Core Node Fluency

Finish this tier and you can ship any backend that talks to a DB and serves JSON.

| # | File | What you learn |
|---|---|---|
| 01 | `01-testing.md` | `node --test`, writing real tests |
| 02 | `02-http-client.md` | built-in `fetch`, calling other APIs |
| 03 | `03-filesystem.md` | `fs/promises`, `path`, reading/writing files |
| 04 | `04-events.md` | EventEmitter — the pattern under Express itself |
| 05 | `05-streams.md` | `pipeline()`, Transform — the Node superpower |
| 06 | `06-websockets.md` | two-way real-time |
| 07 | `07-jobs-queues.md` | BullMQ, background work |
| 08 | `08-env-secrets.md` | dotenv, 12-factor config |
| 09 | `09-logging.md` | pino, structured JSON logs |

**After tier 1:** you can build real backends.

---

## Tier 2 — Makes You Dangerous

Where "junior backend" turns into "senior backend."

| # | File | What you learn |
|---|---|---|
| 10 | `10-modules.md` | CJS vs ESM (`require` vs `import`) |
| 11 | `11-concurrency.md` | `Promise.all`, `allSettled`, `AbortController` |
| 12 | `12-workers.md` | `worker_threads`, `cluster`, PM2 |
| 13 | `13-buffers.md` | binary data, encoding, file magic bytes |
| 14 | `14-redis.md` | cache, pub/sub, rate limiting |
| 15 | `15-security.md` | helmet, rate limit, CORS, safe uploads |

---

## Tier 3 — Production Ops

| # | File | What you learn |
|---|---|---|
| 16 | `16-deployment.md` | Docker + PM2 + systemd |
| 17 | `17-observability.md` | health, metrics, OpenTelemetry |
| 18 | `18-debugging.md` | `--inspect`, clinic.js, flame graphs |

---

## Adjacent Essentials

| # | File | What you learn |
|---|---|---|
| 19 | `19-postgres-deep.md` | indexes, transactions, EXPLAIN |
| 20 | `20-typescript.md` | TS for Node backends |

---

## Capstone

| # | File | What you learn |
|---|---|---|
| 21 | `21-your-first-app.md` | real project ideas, how to start |

---

## Rules of the journey

1. **One file per sitting.** Close the laptop after each Apply.
2. **Skip if genuinely bored.** You can always come back.
3. **Type the code yourself.** Don't copy-paste. Muscle memory matters.
4. **The "Apply to nodelearn today" is non-negotiable.** Reading without building is a trap.
5. **Commit after each Apply.** Tiny commits, big confidence. `git commit -am "day 04: events"`.
6. **Delete this folder when you don't need it.** It's training wheels.

---

**Start at `00-foundation.md`. Go.**
