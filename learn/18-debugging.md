# 18 — Debugging & Profiling

> `console.log` forever, or actual debugging tools. You choose.

---

## Level 1: `console.log` (the honest tool)

Don't be ashamed. For 80% of bugs, `console.log(variable)` is the fastest path.

**Pro tips:**
```js
console.log({ user, tasks });   // labels the values automatically
console.table([{...}, {...}]);   // row output for arrays of objects
console.dir(obj, { depth: null }); // deep nested objects
console.trace('how did we get here?'); // print stack trace
console.time('fetch'); ... console.timeEnd('fetch'); // quick timing
```

When the bug is local and simple, this is fine. Move on.

---

## Level 2: Node's built-in inspector

```
node --inspect src/server.js
node --inspect-brk src/server.js    # pause on first line until debugger attaches
```

Open Chrome, go to `chrome://inspect`, click "inspect" on your Node target. You now have:

- Real breakpoints (click line numbers)
- Step over / into / out
- Variable inspection
- Call stack
- Conditional breakpoints ("break only when `user.id === 'x'`")
- Heap snapshots (find memory leaks)
- CPU profiler (find slow functions)

In VS Code:
```json
// .vscode/launch.json
{
  "type": "node",
  "request": "launch",
  "name": "Debug server",
  "program": "${workspaceFolder}/src/server.js",
  "env": { "NODE_ENV": "development" }
}
```

Then press F5. Breakpoints just work. You should use this at least once a week.

---

## Level 3: The error doesn't happen locally

The dreaded "it works on my machine but not in prod." Steps:

1. **Read the production logs.** Not the vibes — the actual error message and stack trace. 90% of "weird" bugs are fixed by reading.
2. **Correlate with a `requestId`.** You added this in `09-logging.md`. Every log from the failing request will share the ID. You can reconstruct the whole flow.
3. **Reproduce with the same data.** Copy the exact request body/headers from logs and curl it locally.
4. **Dump state at the failure point.** Add temporary logging, deploy, collect, remove.
5. **Still stuck? Attach a debugger to prod** (carefully — it pauses the process). Use `--inspect` with a SSH tunnel.

---

## Level 4: Memory leaks

Symptom: RSS keeps climbing over hours/days, eventually OOM.

### Find it:
```
node --inspect src/server.js
```

Chrome DevTools → Memory tab → take a **heap snapshot**. Run your server under load for a while. Take a **second** snapshot. Compare — the "delta" view shows objects that grew.

### Common causes:

| Cause | Symptom |
|---|---|
| EventEmitter listeners not removed | `MaxListenersExceededWarning` in logs |
| Global cache without TTL | grows forever, never shrinks |
| Closures capturing big objects | debugger shows unexpected retained paths |
| Uncleared `setInterval` | timer callbacks holding onto stale refs |

### The diagnostic tool: `clinic.js`

```
npm install -g clinic
clinic doctor -- node src/server.js
# send traffic at it
# ctrl+c
```

Opens an HTML report that tells you if your bottleneck is:
- **Event loop lag** (you're blocking the main thread)
- **CPU** (profile needed)
- **Memory** (growing without bound)
- **I/O** (waiting on DB/HTTP)

Also in the `clinic` family: `clinic flame` (flame graph of CPU), `clinic bubbleprof` (async operations).

---

## Level 5: Slow requests

Two causes: slow code or slow external calls.

### Slow code (CPU):
```
clinic flame -- node src/server.js
```

Produces an SVG flame graph. Wide bars = time spent there. Find the widest, fix it. Usually it's JSON parsing a giant payload or a regex that backtracks forever.

### Slow external calls:
Usually the DB. Enable query logging:

```js
const prisma = new PrismaClient({ log: ['query'] });
```

Or Pino + histogram metric per query. Then: `EXPLAIN ANALYZE` the slow ones (covered in `19-postgres-deep.md`).

---

## Level 6: The event loop is blocked

Symptom: your server stops responding to health checks under load. Other requests hang.

Diagnose:
```js
const { monitorEventLoopDelay } = require('node:perf_hooks');
const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();

setInterval(() => {
  console.log('event loop lag p99 (ms):', h.percentile(99) / 1e6);
  h.reset();
}, 5000);
```

If p99 goes above 50ms, you have a CPU-bound task hogging the main thread. Move it to `worker_threads` (file 12).

---

## Level 7: Unhandled promise rejections

Old Node: silent kill. Modern Node: warning, but still dangerous.

You already have:
```js
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
});
```

**In production, consider exiting and letting the process manager restart you.** An unhandled rejection usually means invariants are broken and the process is in an unknown state. Safer to die clean.

---

## Level 8: Distributed tracing (for microservices)

If your request flows through 5 services, the bug might not be in the one that errors. OpenTelemetry traces (file 17) show the full path. Essential once you leave monolith-land.

---

## Mental debugging checklist

When stuck, ask yourself in order:

1. What did I expect?
2. What did I get?
3. What's the exact difference?
4. Where in the code does that difference come from?
5. What assumption of mine is wrong?

90% of bugs are because an assumption you had was wrong. The skill is recognizing which one.

---

## Real examples

1. **A heap snapshot that caught a memory leak** — classic story: a WebSocket server leaks 100MB/hour. Devs spend a week guessing. Someone takes two heap snapshots an hour apart, compares, sees 10,000 retained `Buffer` objects — a callback was holding references to old messages. 5-minute fix once you have the data.
2. **Chrome DevTools + `node --inspect` on a live prod process** — some teams keep `--inspect` behind an SSH-tunnel-only port on one instance. When a weird bug happens, they attach a debugger mid-request, pause, inspect. Terrifying and extremely effective.
3. **The "regex backtracking" incident** — a tiny regex change caused p99 latency to jump from 100ms to 10s. The flame graph showed a single function eating 99% of CPU. ReDoS: a crafted input made the regex explore 2^N backtracks. `clinic flame` found it in 10 minutes.

---

## Apply to nodelearn today (~25 min)

Run a real debugging session against your own code.

1. Stop `npm run dev`. Start with: `node --inspect src/server.js`
2. Open Chrome → go to `chrome://inspect` → click **Open dedicated DevTools for Node**
3. In the Sources tab, navigate to `src/services/tasks.service.js`
4. Set a breakpoint on the line inside `getById` that reads `if (!task || task.userId !== userId)`
5. In another terminal: `curl http://localhost:3000/tasks/<some-id> -H "Authorization: Bearer <token>"`
6. DevTools pauses at the breakpoint. **Look at:**
   - `task` in the right-side scope — is it `null` or an object?
   - `userId` — is it what you expected?
   - The call stack — trace how you got here through `asyncHandler`, the route, the auth middleware
7. Step over with F10. Watch the execution flow.
8. Resume with F8.
9. Alternative workflow: create `.vscode/launch.json`:
   ```json
   {
     "version": "0.2.0",
     "configurations": [{
       "type": "node",
       "request": "launch",
       "name": "Debug nodelearn",
       "program": "${workspaceFolder}/src/server.js",
       "envFile": "${workspaceFolder}/.env",
       "console": "integratedTerminal"
     }]
   }
   ```
   Press F5 in VS Code. Breakpoints work in your editor.
10. Commit the launch config: `git commit -am "day 18: vscode debug launch"`

Next time a bug bites you, reach for this instead of `console.log`.

---

## Next

→ `19-postgres-deep.md` — what every backend dev should know about their DB
