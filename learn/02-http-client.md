# 02 — HTTP Client with `fetch`

> Since Node 18, `fetch()` is built-in. Same API as the browser. No `axios` needed.

---

## Why you need this

Your backend will call other backends. Stripe. OpenAI. Slack. Weather APIs. Your own microservices. This is the tool.

---

## 30-second example

```js
const res = await fetch('https://api.github.com/users/torvalds');
const data = await res.json();
console.log(data.name); // "Linus Torvalds"
```

No install. Works in Node 18+. Done.

---

## The POST version

```js
const res = await fetch('https://api.example.com/users', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'omar', email: 'o@o.com' }),
});

if (!res.ok) {
  throw new Error(`API failed: ${res.status}`);
}
const user = await res.json();
```

**Key pattern:** `fetch` does **not** throw on 4xx/5xx. You must check `res.ok` yourself. This trips up everyone once.

---

## Response anatomy

| Property | What it is |
|---|---|
| `res.status` | 200, 404, 500 — the number |
| `res.ok` | `true` if status is 200–299 |
| `res.headers.get('content-type')` | read a header |
| `await res.json()` | parse body as JSON |
| `await res.text()` | parse body as string |
| `await res.arrayBuffer()` | binary data |
| `res.body` | the raw stream (for piping big files) |

---

## Timeouts with `AbortController`

`fetch` has no built-in timeout. Use `AbortSignal`:

```js
const res = await fetch('https://slow-api.com', {
  signal: AbortSignal.timeout(5000), // 5 seconds
});
```

If the request takes longer, it throws an `AbortError`. Clean and standard.

---

## Calling JSON APIs in services

Pattern you'll use everywhere:

```js
async function getWeather(city) {
  const res = await fetch(`https://api.weather.com/${city}`, {
    headers: { 'Authorization': `Bearer ${config.WEATHER_KEY}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw AppError.badRequest(`Weather API failed: ${res.status}`);
  }
  return res.json();
}
```

Wrap external errors in your own `AppError`. Never leak raw fetch errors to the client.

---

## When to use `undici` instead

`fetch` is built on `undici`. If you need **connection pooling, retries, HTTP/2, or streaming uploads with backpressure**, import `undici` directly. For 95% of cases, stick with `fetch`.

---

## Real examples

1. **Stripe's Node SDK under the hood** — it's just `fetch()` with retry-on-idempotency-key and a 30-second timeout. The whole "SDK" is ~200 lines of fetch wrapping. Reading it is a great weekend.
2. **Slack slash commands** — Slack POSTs to your webhook, your backend calls their API back via `fetch` with a bearer token to post the response. Two `fetch()` calls, one flow.
3. **AI chat apps** — every "call OpenAI / Anthropic" action in every app is a `fetch()` to a streaming endpoint. You parse `res.body` as an async iterator of SSE events. This is the hot loop of the entire 2025 AI app boom.

---

## The gotcha

**Never hammer an API in a loop without concurrency limits.**

Bad:
```js
const results = await Promise.all(ids.map(id => fetch(`/x/${id}`)));
```
1000 ids = 1000 simultaneous requests = you get rate-limited or banned.

Good: use `p-limit` or chunk the work. (Covered in `11-concurrency.md`.)

---

## Apply to nodelearn today (~20 min)

Add a GitHub profile lookup to your running app.

1. Create `src/services/github.service.js`:
   ```js
   const AppError = require('../errors/app-error');

   async function getUser(username) {
     const res = await fetch(`https://api.github.com/users/${username}`, {
       headers: { 'User-Agent': 'nodelearn' },
       signal: AbortSignal.timeout(5000),
     });
     if (res.status === 404) throw AppError.notFound('GitHub user not found');
     if (!res.ok) throw AppError.badRequest(`GitHub API failed: ${res.status}`);
     const data = await res.json();
     return { name: data.name, bio: data.bio, followers: data.followers };
   }

   module.exports = { getUser };
   ```
2. Create `src/routes/github.routes.js`:
   ```js
   const { Router } = require('express');
   const asyncHandler = require('../utils/async-handler');
   const githubService = require('../services/github.service');

   const router = Router();
   router.get('/:username', asyncHandler(async (req, res) => {
     res.json(await githubService.getUser(req.params.username));
   }));
   module.exports = router;
   ```
3. Mount in `src/app.js`: `app.use('/github', require('./routes/github.routes'));`
4. **Verify:**
   - `curl http://localhost:3000/github/torvalds` → `{"name":"Linus Torvalds",...}`
   - `curl http://localhost:3000/github/aaaaaaaaaaaaaaa1234` → `{"status":"error","message":"GitHub user not found"}`
5. Commit: `git commit -am "day 02: github lookup"`

You just called a real external API, handled the error path, and routed everything through your own error handler.

---

## Next

→ `03-filesystem.md` — reading and writing files the async way
