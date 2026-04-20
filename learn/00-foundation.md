# 00 — Foundation: The 8 Ideas Already In Your Code

> You already built this project. This file is the tour that turns "I copied it" into "I could rebuild it."

---

## Why this recap exists

Your `nodelearn` backend is already running. It has auth, task CRUD, streaming, graceful shutdown — all the parts. But "it works" and "I understand why" are different things.

This day 0 file is the checklist. If you can't explain each idea below in two sentences without peeking at the code, you're not ready for day 1. (It's fine. Most people aren't on the first pass. Come back after a week.)

---

## The project in one picture

```
src/
├── server.js       start + graceful shutdown
├── app.js          wire everything together
├── config.js       read .env, validate, freeze
├── prisma.js       one PrismaClient for the whole app
│
├── middleware/     things that run BEFORE your handler
│   ├── logger.js       log every request
│   ├── auth.js         check JWT → req.user
│   ├── validate.js     Zod schema check
│   └── error-handler.js  catches everything
│
├── routes/         thin handlers — call a service, send a response
├── services/       the actual brain (business logic)
├── schemas/        Zod rules for request bodies
├── errors/         AppError class
└── utils/
    ├── async-handler.js   catches errors from async functions
    └── jwt.js             sign & verify tokens
```

**Rule of thumb:** routes = waiters, services = kitchen, Prisma = pantry.

---

## The request flow (memorize this one picture)

```
Request
   ↓
express.json()     parse body
   ↓
logger             log it
   ↓
route match        /auth /users /tasks /stream
   ↓
validate(schema)   (writes) strip + check body
   ↓
auth middleware    (protected) → req.user
   ↓
asyncHandler(fn)   run your handler, catch errors
   ↓
service function   business logic + Prisma
   ↓
res.json(result)
   ↓
(on ANY error) → error-handler → JSON response
```

**All failures land in one place:** `src/middleware/error-handler.js`. Any step can fail. The error handler is how they all come home.

---

## The 8 Node ideas baked into your code

| Idea | Where it lives | Why it matters |
|---|---|---|
| async/await | every service | single-thread, non-blocking I/O |
| middleware chain | `app.js` | the whole Express mental model |
| module = singleton | `prisma.js` | no DI container needed |
| fail fast | `config.js` | bad env = crash at startup, not 3am |
| centralized errors | `error-handler.js` + `AppError` | no try/catch spaghetti |
| streaming | `stream.routes.js` | SSE + file pipe, no RAM waste |
| event loop aware | `bcrypt.hash()`, `setInterval` | async crypto, non-blocking timers |
| graceful shutdown | `server.js` | no connection resets on deploy |

**When you forget what a file does, come back to this table.**

---

## Real examples — where each of these shows up in real products

1. **Middleware chain** → Every Express app on the planet. Shopify's checkout routes use 12+ middlewares in order: CSRF check, rate limit, session, cart load, validation, handler. Same pattern you use, just longer.
2. **Module-as-singleton** → Every ORM in every Node app uses this. One `new PrismaClient()` per process, imported everywhere. When people get it wrong (a fresh client per request), they exhaust their database's connection pool and production dies.
3. **Graceful shutdown** → Kubernetes sends your pod a `SIGTERM` then waits 30 seconds before `SIGKILL`. Without your `server.js` handler, every rolling deploy would drop requests in flight. This is why your users don't see "connection reset" during deploys.
4. **Centralized errors** → Stripe's API returns the same JSON error shape for every failure (`{type, code, message}`). They do this with one error handler at the top of their stack, exactly like your `error-handler.js`. It's why their errors are documentable.
5. **Fail fast on config** → Etsy famously had an outage in ~2013 because a config typo only surfaced under load hours after deploy. Your `config.js` rejects bad env vars at startup — crash in 50ms, not at 3am.
6. **Streaming** → ChatGPT streams tokens back over SSE using the same `res.write(...)` pattern in your `stream.routes.js`. Same protocol, different payload.
7. **Event loop awareness** → If you ever call `bcrypt.hashSync()` in a real server, every other request freezes while it runs. Using the async version (which you do) hands the work to libuv's thread pool. This is the difference between 1 req/sec and 10,000.
8. **Centralized async error handling** → Express 4 hangs forever on unhandled async rejections. Your `asyncHandler` wraps around it so errors always reach the error middleware. The pattern behind basically every production Express app.

---

## Prove it boots (the 90-second sanity check)

Before starting day 01, confirm your project still runs end-to-end:

```bash
npm run dev
```

In another terminal:
```bash
curl http://localhost:3000/health
# → {"status":"ok"}

curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@me.com","password":"password123","name":"Me"}'
# → {"user":{...},"token":"eyJ..."}

curl http://localhost:3000/users/me -H "Authorization: Bearer <paste-token>"
# → {"id":"...","email":"me@me.com",...}
```

If any of those fail, fix them before moving on. Day 01 assumes a working app.

---

## Apply to nodelearn today (20 minutes)

A self-audit. Open each file listed and answer the question **without running the code**. If you can't, open the file and stare at it until you can.

1. **`src/server.js`** — where is the SIGTERM handler? What does it do in order before the process exits?
2. **`src/app.js`** — list the middleware in the exact order they run. (Answer: `express.json → logger → routes → 404 catcher → errorHandler`.)
3. **`src/config.js`** — what happens if you start the app with `JWT_SECRET=short`? (Answer: it should crash at startup with a Zod error. Try it: `JWT_SECRET=short npm run dev`.)
4. **`src/prisma.js`** — why is this file only 2 lines long? Why isn't it a class?
5. **`src/errors/app-error.js`** — name all four factory methods.
6. **`src/middleware/error-handler.js`** — what's the difference between how it handles an `isOperational` error vs an unknown one?
7. **`src/services/tasks.service.js`** — why does `getById` return `"not found"` when the task exists but belongs to another user? (Hint: enumeration.)
8. **`src/routes/stream.routes.js`** — why is `req.on('close', () => clearInterval(...))` the most important line in the file?

Score yourself. 8/8 = move to day 01 tomorrow. Under 6 = re-read `LEARN.md` and try again in two days. **No shame in taking two runs.** This is the foundation; every other file builds on it.

---

## Mantras for the road

- Routes should be boring.
- Services should be testable without a server.
- Prisma is the data layer. Don't wrap it.
- If it feels like Laravel, it's probably wrong here.
- One config file. One Prisma client. One error handler. One of everything.

---

## Next

→ `01-testing.md` — making "it works" provable
