# 04 — EventEmitter

> The pattern under Express, streams, sockets, and pretty much every Node library.

---

## Why you need this

You already used it:
```js
req.on('close', () => clearInterval(interval));
```

That `req.on` is an EventEmitter method. Once you see the pattern you'll see it everywhere.

---

## The shape

```js
const { EventEmitter } = require('node:events');

const bus = new EventEmitter();

bus.on('user.registered', (user) => {
  console.log('New user:', user.email);
});

bus.emit('user.registered', { email: 'o@o.com' });
```

Three verbs:
| Verb | What it does |
|---|---|
| `on(event, fn)` | subscribe |
| `emit(event, ...args)` | publish |
| `off(event, fn)` | unsubscribe |

That's 90% of what you need.

---

## Making your own class emit events

```js
const { EventEmitter } = require('node:events');

class OrderService extends EventEmitter {
  placeOrder(order) {
    // ... save to DB
    this.emit('order.placed', order);
  }
}

const orders = new OrderService();
orders.on('order.placed', (order) => sendEmail(order));
orders.on('order.placed', (order) => notifySlack(order));

orders.placeOrder({ id: 1 });
// both subscribers fire
```

One emit, many listeners. Loose coupling without a framework.

---

## Why this matters conceptually

Express is an EventEmitter. The `http` server is an EventEmitter. Streams are EventEmitters. When you understand this one class, **half of Node's standard library stops looking mysterious**.

```js
server.on('request', (req, res) => ...);   // this is EventEmitter
stream.on('data', (chunk) => ...);         // this is EventEmitter
stream.on('end', () => ...);               // this is EventEmitter
process.on('SIGTERM', () => ...);          // this is EventEmitter
```

All the same pattern.

---

## Real examples

1. **Shopify's checkout pipeline** — when an order is placed, an in-process event bus emits `'order.created'`. Listeners: inventory service, fraud check, email, analytics, fulfillment. New feature? Add a listener. Nothing else changes. Loose coupling at its best.
2. **Your own SSE cleanup** (file 05 route) — `req.on('close', ...)` is an EventEmitter fired by Express when the client disconnects. Without that one line, the countdown interval would leak forever. You already used EventEmitter without knowing its name.
3. **Discord bots** — `client.on('messageCreate', handler)` from `discord.js`. The entire bot framework is "listen for events, respond." You'll find this pattern in every chat bot, Slack integration, and scraper.

---

## Async listeners are tricky

```js
bus.on('user.registered', async (user) => {
  await sendEmail(user);  // if this throws, NO ONE catches it
});
```

EventEmitter is **sync-flavored**. Errors from async listeners do **not** bubble up to `emit()`. You must catch them inside:

```js
bus.on('user.registered', async (user) => {
  try {
    await sendEmail(user);
  } catch (err) {
    logger.error({ err }, 'email failed');
  }
});
```

Or use `events.on()` async iterator for a more structured pattern (advanced).

---

## Memory leak warning

```js
function handleThing() { ... }
emitter.on('thing', handleThing);
// later, 10,000 times...
emitter.on('thing', handleThing);
```

Every call to `.on()` adds a listener. If you never `.off()` them, memory climbs. Node warns at 10 listeners by default:

```
(node:1234) MaxListenersExceededWarning: Possible EventEmitter memory leak detected.
```

**Rule:** for long-lived emitters, always pair `.on()` with `.off()` (or use `.once()` if you only need the event once).

---

## `once()` — the cleanup-free version

```js
bus.once('server.ready', () => console.log('ready!'));
// fires exactly one time, then auto-unsubscribes
```

---

## When NOT to use EventEmitter

For **distributed** pub/sub (multiple servers), you want Redis pub/sub or a message queue. EventEmitter is in-process only — events don't leave the Node instance.

---

## Apply to nodelearn today (~20 min)

Wire an in-process event bus into your auth flow.

1. Create `src/events/bus.js`:
   ```js
   const { EventEmitter } = require('node:events');
   const bus = new EventEmitter();
   module.exports = bus;
   ```
2. In `src/services/auth.service.js`, import the bus at the top and emit after a successful register:
   ```js
   const bus = require('../events/bus');
   // ... inside register(), right before the return:
   bus.emit('user.registered', { id: user.id, email: user.email });
   ```
3. In `src/server.js`, add a listener after the imports:
   ```js
   const bus = require('./events/bus');
   bus.on('user.registered', (u) => {
     console.log(`[event] user.registered: ${u.email} (${u.id})`);
   });
   ```
4. **Verify:**
   - Restart the server
   - `curl -X POST http://localhost:3000/auth/register -H "Content-Type: application/json" -d '{"email":"bus@test.com","password":"password123","name":"Bus"}'`
   - Watch the server console — you should see `[event] user.registered: bus@test.com (...)`
5. Commit: `git commit -am "day 04: event bus"`

You just decoupled side effects from business logic. Any future side effect (send email, notify Slack, log analytics) is now one `bus.on(...)` call away — no touching the auth service.

This bus file is reused by **day 06** (WebSockets) and **day 07** (queues).

---

## Next

→ `05-streams.md` — the Node superpower you've only scratched
