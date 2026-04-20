# nodelearn — The Fun Map

> Read this top-to-bottom in 5 minutes. Every section is tiny on purpose.
> When your brain wanders, jump to the next heading. You won't miss anything.

---

## 1. What is this project?

A small Express + Prisma + PostgreSQL backend built to teach **the Node.js way** — not the Laravel way in JavaScript clothes.

You already built it. This file is the tour guide.

---

## 2. The One-Minute Map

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

## 3. The Request Flow (memorize this one picture)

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

Any step can fail. **All failures land in one place:** `error-handler.js`.

---

## 4. The 8 Node Ideas Baked Into The Code

| Idea | Where it lives | Why it matters |
|---|---|---|
| async/await | every service | single-thread, non-blocking |
| middleware chain | `app.js` | the whole Express mental model |
| module = singleton | `prisma.js` | no DI container needed |
| fail fast | `config.js` | bad env = crash at startup, not 3am |
| centralized errors | `error-handler.js` + `AppError` | no try/catch spaghetti |
| streaming | `stream.routes.js` | SSE + file pipe, no RAM waste |
| event loop aware | `bcrypt.hash()`, `setInterval` | async crypto, non-blocking timers |
| graceful shutdown | `server.js` | no connection resets on deploy |

**When you forget what a file does, come back to this table.**

---

## 5. What We Just Fixed (the consistency pass)

Before: `async-handler.js` existed but nothing used it. Lonely orphan.

After: **every async handler** is now wrapped in `asyncHandler(...)`, and the `validate` middleware forwards errors via `next(err)` instead of throwing into the void.

Five files touched. No behavior change. The code just matches the pattern it was teaching.

**Why we care:** Express 5 secretly catches thrown errors for you. Express 4 (which is still everywhere in the wild) does not. Learning the `asyncHandler` wrap now means you're portable.

---

## 6. Your Learning Path — Do These In Order

Pick one at a time. Do not look past the current box.

**[ ] Step A — Prove it boots**
```
npx prisma generate
npm run dev
curl http://localhost:3000/health
```
You should see `{"status":"ok"}`. Nothing else matters until this works.

**[ ] Step B — Register yourself**
```
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@me.com","password":"password123","name":"Me"}'
```
Copy the `token` from the response. You just created a user + got a JWT.

**[ ] Step C — Use your token**
```
curl http://localhost:3000/users/me -H "Authorization: Bearer <token>"
```
That's auth middleware + JWT verify + service call in one line.

**[ ] Step D — Make a task, list it, delete it**
Work through the 4 task endpoints. Feel the CRUD.

**[ ] Step E — Break it on purpose**
- Send bad JSON → see the 400
- Send no token → see the 401
- Request a task that doesn't exist → see the 404

Every error path is the code you just wrote. Smile at it.

**[ ] Step F — Watch SSE work**
```
curl -N http://localhost:3000/stream/countdown
```
10 events, one per second. This is the event loop flexing.

---

## 7. When You Get Stuck (2 rules)

1. **Read the error, not the vibes.** Node stack traces point at real line numbers. Open that line.
2. **Trace the flow in section 3.** 90% of bugs are "I forgot a middleware ran before my handler."

---

## 8. What To Try Next (only after step F)

Pick ONE. Don't pick two.

- **Add a refresh token endpoint** — learn token lifecycle
- **Add request IDs** — learn log correlation
- **Add `node --test` tests** — learn the built-in test runner
- **Add rate limiting on `/auth/login`** — learn defensive middleware

---

## 9. Mantras For The Road

- Routes should be boring.
- Services should be testable without a server.
- Prisma is the data layer. Don't wrap it.
- If it feels like Laravel, it's probably wrong here.
- One config file. One Prisma client. One error handler. One of everything.

---

**You're good. Close this file and run Step A.**
