# 06 — WebSockets

> When SSE isn't enough: two-way real-time over a single long-lived socket.

---

## SSE vs WebSockets in one table

| Need | Pick |
|---|---|
| Server pushes updates to client | **SSE** |
| Client also sends live messages | **WebSockets** |
| Chat rooms, multiplayer, collaborative editing | **WebSockets** |
| Notifications, live feeds, progress | **SSE** |

Rule: if the client needs to *talk back constantly*, WebSockets. Otherwise SSE.

---

## The library: `ws`

```
npm install ws
```

Small, fast, zero-dependency. Used by every other WebSocket library under the hood.

---

## 60-second server

```js
const { WebSocketServer } = require('ws');
const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (ws) => {
  console.log('client connected');

  ws.on('message', (data) => {
    console.log('got:', data.toString());
    ws.send(`echo: ${data}`);
  });

  ws.on('close', () => console.log('client left'));
});
```

Start it, then open a browser console:

```js
const sock = new WebSocket('ws://localhost:8080');
sock.onmessage = (e) => console.log(e.data);
sock.onopen = () => sock.send('hi');
```

You just built a real-time echo server. That's the whole protocol.

---

## Mounting WebSockets on your Express server

You don't run Express on port 3000 and WebSockets on port 8080. You share one HTTP server:

```js
const http = require('node:http');
const app = require('./app');
const { WebSocketServer } = require('ws');

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  // req is the original upgrade request — you can auth here
});

server.listen(3000);
```

Now `http://localhost:3000` is your API and `ws://localhost:3000` is the WebSocket. Same port.

---

## Auth — the #1 WebSocket footgun

Browsers **cannot** set custom headers on WebSocket connections. So the normal `Authorization: Bearer <token>` doesn't work. Three patterns:

1. **Token in query string:** `ws://localhost:3000?token=abc` — then verify in the `connection` handler.
2. **Token in first message:** client sends `{type:'auth', token:'abc'}` immediately after connecting.
3. **Cookie-based:** if you already have auth cookies, they travel with the upgrade.

Pick one, be consistent. Don't forget to close unauthorized sockets with `ws.close(1008, 'Unauthorized')`.

---

## Broadcasting to all clients

```js
wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    for (const client of wss.clients) {
      if (client !== ws && client.readyState === 1) {
        client.send(data);
      }
    }
  });
});
```

That's a chat room in 8 lines. Seriously.

---

## Rooms (group messaging)

`ws` has no built-in "room" concept. Track it yourself:

```js
const rooms = new Map(); // roomId -> Set<WebSocket>

function join(roomId, ws) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Set());
  rooms.get(roomId).add(ws);
  ws.on('close', () => rooms.get(roomId).delete(ws));
}
```

If this gets hairy, **upgrade to socket.io** — it gives you rooms, acknowledgments, fallbacks, and reconnection for free.

---

## The gotcha: connections across multiple servers

If you scale to 3 Node instances behind a load balancer, a client connected to instance A **cannot** be messaged from instance B. You need a pub/sub layer (Redis) to broadcast across instances. You'll meet this in `14-redis.md`.

---

## Real examples

1. **Figma multiplayer** — every cursor movement is a WebSocket message. Drag a shape, see your teammate's cursor track it in 50ms. Pure `ws` + operational transforms under the hood.
2. **Slack's typing indicator** — "omar is typing…" is a single WebSocket event. The entire client-to-client handshake is a 30-byte message, ignored by the DB.
3. **Linear's live issue updates** — update a title in one browser tab, watch it flicker in another tab open on the same issue. Pub/sub over WebSockets, no polling.
4. **Stock tickers / crypto dashboards** — prices change 50 times a second. Polling would melt the server. One long-lived WebSocket fans out to thousands of viewers.

---

## Heartbeats — because clients lie about being connected

A phone going into sleep mode doesn't always close the socket cleanly. You end up with "zombie" connections. Fix:

```js
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
});
```

Every 30s, ping each client. If they didn't respond to the last ping, kill them.

---

## Apply to nodelearn today (~30 min)

Attach WebSockets to your existing server and broadcast task creations live.

1. `npm install ws`
2. Refactor `src/server.js` to share an HTTP server with both Express and `ws`:
   ```js
   const http = require('node:http');
   const { WebSocketServer } = require('ws');
   const app = require('./app');
   const config = require('./config');
   const prisma = require('./prisma');
   const bus = require('./events/bus');   // from day 04
   const { verifyToken } = require('./utils/jwt');

   const server = http.createServer(app);
   const wss = new WebSocketServer({ noServer: true });

   server.on('upgrade', (req, socket, head) => {
     const url = new URL(req.url, `http://${req.headers.host}`);
     const token = url.searchParams.get('token');
     try {
       const { userId } = verifyToken(token);
       wss.handleUpgrade(req, socket, head, (ws) => {
         ws.userId = userId;
         wss.emit('connection', ws, req);
       });
     } catch {
       socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
       socket.destroy();
     }
   });

   bus.on('task.created', (task) => {
     for (const client of wss.clients) {
       if (client.userId === task.userId && client.readyState === 1) {
         client.send(JSON.stringify({ type: 'task.created', task }));
       }
     }
   });

   server.listen(config.PORT, () => console.log(`listening on ${config.PORT}`));
   ```
3. In `src/services/tasks.service.js`, emit `'task.created'` from `create()` after the Prisma call:
   ```js
   const bus = require('../events/bus');
   // inside create(), after prisma.task.create:
   bus.emit('task.created', task);
   return task;
   ```
4. **Verify:**
   - Open browser console at `http://localhost:3000`
   - Paste (replace TOKEN): `const s = new WebSocket('ws://localhost:3000?token=TOKEN'); s.onmessage = e => console.log(JSON.parse(e.data));`
   - In another terminal: `curl -X POST http://localhost:3000/tasks -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" -d '{"title":"live!"}'`
   - Browser console logs `{type: 'task.created', task: {...}}` instantly
5. Commit: `git commit -am "day 06: websockets + live task events"`

Your event bus from day 04 just became the backbone of real-time.

---

## Next

→ `07-jobs-queues.md` — background work that doesn't block the request
