# 21 — Your First Real App

> You've read enough. Time to build.

---

## The rule

**You will not learn Node.js by reading files in `learn/`. You will learn Node.js by building something that doesn't exist yet.**

This file is the last one. Pick a project, start, ship it.

---

## How to pick a project

Good first-app criteria:
- **You personally want it to exist.** (Not "a Twitter clone" — a thing YOU use.)
- **It uses 3–5 things from this folder.** (Not 20.)
- **It fits in a weekend for v1.** (Not a 3-month saga.)
- **Someone else can use it.** (Real URL, real users — even if that user is just your friend.)

If you can't tell your grandma what it does in one sentence, it's too complex for v1.

---

## 8 first-app ideas (pick one, stop reading)

### 1. **URL Shortener**
- Users create short links. Redirect when visited. Track click count.
- Teaches: CRUD, auth, Redis caching, path params, 302 redirects.
- Stretch: analytics dashboard, custom slugs, QR codes.

### 2. **Pomodoro Tracker API**
- Start a 25-minute session. Mark it complete. See daily/weekly stats.
- Teaches: JWT auth, time handling, aggregation queries, streaming progress (SSE).
- Stretch: WebSocket live status for a browser extension.

### 3. **Personal Bookmark Manager**
- Save URLs with tags and notes. Search across them. Fetch metadata (title, favicon) from each page.
- Teaches: `fetch()`, HTML parsing, full-text search, file storage for thumbnails.
- Stretch: background job to re-check dead links weekly.

### 4. **Weekly Digest Mailer**
- Users subscribe to an RSS feed. Every Monday, they get a digest email of that week's posts.
- Teaches: BullMQ (scheduled jobs), fetch, HTML emails, retry logic.
- Stretch: AI-generated summaries via the Claude API.

### 5. **Simple Chat Server**
- Real-time chat with rooms. Auth, history persisted, online status.
- Teaches: WebSockets, Redis pub/sub, broadcasting, presence tracking.
- Stretch: typing indicators, message reactions.

### 6. **Habit Tracker**
- Log daily habits. See streaks. Get reminders.
- Teaches: time-series data, scheduled jobs, push notifications (or email).
- Stretch: a streak visualization API that returns SVG.

### 7. **Webhook Inspector**
- Expose a unique URL. Anything POSTed to it is captured and shown. Like `webhook.site` but yours.
- Teaches: dynamic routes, streaming SSE (show webhooks as they arrive), body parsing every content type.
- Stretch: replay captured webhooks to another URL.

### 8. **RSS-to-Slack Bot**
- Watches N RSS feeds. When a new item appears, posts to Slack.
- Teaches: cron jobs, dedup, external API calls, retries.
- Stretch: per-user feed subscriptions, filtering rules.

---

## Real examples

1. **DHH's Basecamp prototype** — famously started as a few Ruby files on a single server. Became a company. The lesson: "start embarrassingly small" is the only way anyone has ever shipped.
2. **Pieter Levels / Nomad List** — one dev, one PHP file, eventually millions in ARR. He's almost allergic to "good architecture." He ships.
3. **Your classmate's side project that became their job** — every senior dev has one. The reason they got hired wasn't "I studied React for 6 months." It was "I built this thing, here's the link."

The common thread: they all started with a tiny, embarrassing v1 that solved ONE concrete problem for ONE real person.

---

## How to actually start (the anti-procrastination recipe)

**Day 1 — skeleton (2 hours max)**
1. Copy this `nodelearn` project to a new folder. Rename it.
2. Replace the `Task` model with your core entity (link, pomodoro, bookmark, whatever).
3. Get ONE endpoint working end-to-end: auth → validate → service → DB → response.
4. Stop. Commit. Push to GitHub.

**Day 2 — the core loop (2 hours max)**
5. Add the 2–3 other endpoints that complete the main feature.
6. Hit them all with curl. They work. Commit.

**Day 3 — the one hard thing (2 hours max)**
7. Pick the single most interesting technical challenge of the project (e.g., SSE, a queue, an external API) and build just that.
8. Nothing else matters today.

**Day 4 — polish for real**
9. Deploy it somewhere (Fly.io, Railway, or a DigitalOcean droplet).
10. Add a domain if you want to get fancy.
11. Use your own app. Find the first bug. Fix it.

**Day 5 — share**
12. Show one person. They will be kinder than Hacker News. Shipping to an audience of 1 is still shipping.

---

## Apply to nodelearn today (~30 min — the scaffold)

Don't overthink it. Clone and gut.

1. From your parent folder:
   ```
   cp -r D:/projects/nodelearn D:/projects/myfirstapp
   cd D:/projects/myfirstapp
   rm -rf node_modules .git
   ```
2. Open `package.json`. Change `"name"` to your project name. Run `npm install`.
3. Open `prisma/schema.prisma`. **Keep** the `User` model (free auth). **Delete** the `Task` model. Replace it with your chosen entity. Example for a URL shortener:
   ```prisma
   model Link {
     id        String   @id @default(uuid())
     slug      String   @unique
     target    String
     userId    String
     user      User     @relation(fields: [userId], references: [id])
     clicks    Int      @default(0)
     createdAt DateTime @default(now())
     @@index([userId])
   }
   ```
4. Update the relation on `User`: `links Link[]` instead of `tasks Task[]`.
5. Create a fresh database + migration:
   ```
   createdb myfirstapp    # or equivalent for your OS
   # update DATABASE_URL in .env to point at myfirstapp
   npx prisma migrate dev --name init
   ```
6. Delete `src/routes/tasks.routes.js`, `src/services/tasks.service.js`, `src/schemas/tasks.schema.js`. Unmount the route in `src/app.js`.
7. Copy the deleted files as `links.routes.js` / `links.service.js` / `links.schema.js`. Do a find-replace: `task` → `link`, `Task` → `Link`, `tasks` → `links`, `createTaskSchema` → `createLinkSchema`.
8. `git init && git add . && git commit -m "scaffold from nodelearn"`
9. Push to GitHub. New repo, new journey. `git remote add origin ...`
10. **Verify:** `npm run dev` + register a user + create one `Link` via curl. If that works, you have a working first app skeleton. Ship from here.

Nothing about this is "cheating." Every pro starts from a template. The work that matters is what you build ON TOP.

---

## The commandments

1. **Build, don't read.** You have enough input. Output.
2. **v1 is embarrassing, v2 is better.** Ship the embarrassing one anyway.
3. **Git commit every working state**, even if small. You'll need to roll back.
4. **When stuck for >30 min, step away.** Walk, shower, sleep. Solutions arrive when you're not typing.
5. **Don't rewrite.** Refactor in place. "I should start over with a better structure" is a trap.
6. **Don't add features until the core loop works.** Auth + one thing + deploy, THEN features.
7. **Use boring tech.** You already have Express + Prisma + Postgres. Don't bring in a new framework mid-project.
8. **Log everything.** When it breaks in prod, logs are your only friend.

---

## When you're stuck — the triage ladder

1. **Read the error.** Actually read it. Line number, file, message.
2. **Isolate the failure.** Can you reproduce it in a `scratch.js` file with 10 lines?
3. **Check the data.** Is the DB row actually what you think it is? `psql`, `SELECT *`, look.
4. **Revert to last working commit.** Diff what changed. The bug is there.
5. **Rubber duck.** Explain it out loud. 50% of bugs solve themselves.
6. **Ask a human.** Stack Overflow, Discord, a friend. Include what you tried.

Only then: Google / AI. In that order. Don't jump to AI first — it's a habit that atrophies the debugging muscle you just grew.

---

## Keep learning (after your first app ships)

- **Build a second project** in a different domain. You'll use 30% the same patterns and 70% new ones.
- **Read one good Node codebase** end-to-end. Suggestions: `fastify`, `undici`, `prisma` itself.
- **Rewrite parts of your app in TypeScript** (file 20).
- **Add tests** for the tricky parts (file 01).
- **Add metrics** (file 17) — see how your app actually performs.
- **Contribute to an open-source Node project.** One PR. It teaches you more than a month of tutorials.

---

## The mantra to end on

You know more than you think. The only thing separating you from "real Node developer" is having shipped something.

**Close this file. Open a new directory. `npm init -y`. Go.**

---

## (Journey complete)

You've read:
- `00-foundation.md` (day 0) + 21 topic files (days 01–21)
- ~22 days of learning covering the whole Node.js backend surface
- The gotchas, the patterns, the escape hatches
- **And every single day you changed real files in `src/`.** That's the important part.

If you followed the "Apply to nodelearn today" steps, your project now has:
tests, github integration, CSV export, an event bus, streaming exports,
WebSockets, a job queue, strict config, Pino logging, a parallel dashboard,
a worker thread, gzipped exports, Redis caching, helmet/CORS/rate-limit,
a Dockerfile, Prometheus metrics, a DB index, a TS sandbox — and now a
scaffold of your first real app.

What remains is the only thing that ever mattered: **building.**

Good luck. You've got this.
